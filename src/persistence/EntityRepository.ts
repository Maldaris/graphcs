import { Entity } from '../core/Entity';
import { EntityTypeRegistry } from '../core/EntityTypeRegistry';
import { MapDatabase, EntityRow } from './MapDatabase';
import { 
    SerializedEntityInstance, 
    serializeEntityInstance, 
    deserializeEntityInstance 
} from './entitySerdes';
import { SerializedComponent } from '../serialization/types';

/**
 * Repository for entity persistence operations.
 * 
 * Provides a high-level API for saving, loading, and querying entities
 * using the MapDatabase for storage.
 * 
 * @example
 * ```typescript
 * const db = new MapDatabase('./data/game.db');
 * const repo = new EntityRepository(db);
 * 
 * // Save an entity
 * repo.save(entity, 'map-1');
 * 
 * // Load all entities for a map
 * const entities = repo.loadByMap('map-1');
 * 
 * // Query by type
 * const players = repo.findByType('map-1', 'Player');
 * ```
 */
export class EntityRepository {
    private _db: MapDatabase;
    
    /**
     * Create a new EntityRepository.
     * @param db - The MapDatabase to use for storage
     */
    constructor(db: MapDatabase) {
        this._db = db;
    }
    
    /**
     * Save an entity to the database.
     * 
     * The entity is serialized using its EntityType and stored with
     * only the component overrides (values that differ from defaults).
     * If the EntityType has a spatialConfig, position is extracted and
     * stored in indexed columns for efficient spatial queries.
     * 
     * @param entity - The entity to save
     * @param mapId - The map this entity belongs to
     * @param resolveParentId - Optional remap for persisted parent IDs (e.g. root → map scope)
     * @throws Error if the entity's EntityType cannot be determined
     */
    save(
        entity: Entity,
        mapId: string,
        resolveParentId?: (parentId: string | null) => string | null,
    ): void {
        const entityType = EntityTypeRegistry.getForEntity(entity);
        if (!entityType) {
            throw new Error(
                `Cannot save entity '${entity.id}': EntityType not found. ` +
                `Make sure the entity was created from a registered EntityType.`
            );
        }
        
        const serialized = serializeEntityInstance(entity, entityType);
        
        // Extract spatial position if configured
        let posX: number | null = null;
        let posY: number | null = null;
        
        if (entityType.spatialConfig) {
            const { componentClass, xField, yField } = entityType.spatialConfig;
            const component = entity.getComponent(componentClass);
            if (component) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const anyComponent = component as any;
                posX = typeof anyComponent[xField] === 'number' ? anyComponent[xField] : null;
                posY = typeof anyComponent[yField] === 'number' ? anyComponent[yField] : null;
            }
        }
        
        this._db.upsertEntity({
            id: serialized.id,
            parentId: resolveParentId
                ? resolveParentId(serialized.parentId ?? null)
                : (serialized.parentId ?? null),
            entityType: serialized.entityType,
            overrides: JSON.stringify(serialized.overrides),
            posX,
            posY,
        });
        
        this._db.linkEntityToMap(mapId, serialized.id);
    }
    
    /**
     * Save multiple entities in a single transaction.
     * 
     * Note: This only upserts the provided entities. It does NOT delete
     * entities that are in the database but not in the provided list.
     * Use syncToMap() for full synchronization.
     * 
     * @param entities - The entities to save
     * @param mapId - The map these entities belong to
     */
    saveMany(entities: Entity[], mapId: string): void {
        this._db.driver.transaction(() => {
            for (const entity of entities) {
                this.save(entity, mapId);
            }
        });
    }
    
    /**
     * Synchronize the database to match the provided entities exactly.
     * 
     * This method:
     * 1. Saves/updates all provided entities
     * 2. Deletes any entities in the database that are NOT in the provided list
     * 
     * Use this when you want the database to be an exact snapshot of the world.
     * 
     * @param entities - The complete list of entities for this map
     * @param mapId - The map to synchronize
     * @param resolveParentId - Optional remap for persisted parent IDs (e.g. root → map scope)
     */
    syncToMap(
        entities: Entity[],
        mapId: string,
        resolveParentId?: (parentId: string | null) => string | null,
    ): void {
        this._db.driver.transaction(() => {
            // Get all entity IDs currently in the database for this map
            const existingRows = this._db.getEntitiesForMap(mapId);
            const existingIds = new Set(existingRows.map(row => row.id));
            
            // Build set of entity IDs we're saving
            const savingIds = new Set(entities.map(e => e.id));
            
            // Find IDs to delete (in DB but not in world)
            const idsToDelete: string[] = [];
            for (const existingId of existingIds) {
                if (!savingIds.has(existingId)) {
                    idsToDelete.push(existingId);
                }
            }
            
            // Delete orphaned entities
            for (const id of idsToDelete) {
                this._db.deleteEntity(id);
            }
            
            // Save/update all current entities
            for (const entity of entities) {
                this.save(entity, mapId, resolveParentId);
            }
        });
    }
    
    /**
     * Load all entities for a map.
     * 
     * Entities are returned sorted by their EntityType's loadOrder.
     * 
     * @param mapId - The map to load entities from
     * @returns Array of Entity instances
     */
    loadByMap(mapId: string): Entity[] {
        return this.loadByMapWithParents(mapId).entities;
    }
    
    /**
     * Load all entities for a map along with their parent relationships.
     * 
     * Entities are returned sorted by their EntityType's loadOrder.
     * The parentMap maps entity IDs to their parent entity IDs.
     * 
     * @param mapId - The map to load entities from
     * @returns Object with entities array and parentMap
     */
    loadByMapWithParents(mapId: string): { 
        entities: Entity[]; 
        parentMap: Map<string, string>; 
    } {
        const rows = this._db.getEntitiesForMap(mapId);
        
        // Sort by EntityType loadOrder
        rows.sort((a, b) => {
            const typeA = EntityTypeRegistry.resolveByName(a.entity_type);
            const typeB = EntityTypeRegistry.resolveByName(b.entity_type);
            return (typeA?.loadOrder ?? 99) - (typeB?.loadOrder ?? 99);
        });
        
        const entities: Entity[] = [];
        const parentMap = new Map<string, string>();
        
        for (const row of rows) {
            const entity = this._deserializeRow(row);
            entities.push(entity);
            
            if (row.parent_id) {
                parentMap.set(row.id, row.parent_id);
            }
        }
        
        return { entities, parentMap };
    }
    
    /**
     * Load a single entity by ID.
     * 
     * @param entityId - The entity ID to load
     * @returns The Entity or undefined if not found
     */
    load(entityId: string): Entity | undefined {
        const row = this._db.getEntity(entityId);
        if (!row) return undefined;
        
        return this._deserializeRow(row);
    }
    
    /**
     * Delete an entity from the database.
     * 
     * @param entityId - The entity ID to delete
     */
    delete(entityId: string): void {
        this._db.deleteEntity(entityId);
    }
    
    /**
     * Delete multiple entities.
     * 
     * @param entityIds - The entity IDs to delete
     */
    deleteMany(entityIds: string[]): void {
        this._db.driver.transaction(() => {
            for (const entityId of entityIds) {
                this._db.deleteEntity(entityId);
            }
        });
    }
    
    /**
     * Find entities by EntityType.
     * 
     * @param mapId - The map to search in
     * @param entityType - The EntityType name to filter by
     * @returns Array of matching Entity instances
     */
    findByType(mapId: string, entityType: string): Entity[] {
        const rows = this._db.getEntitiesByType(mapId, entityType);
        return rows.map(row => this._deserializeRow(row));
    }
    
    /**
     * Find entities within a bounding box.
     * 
     * Uses indexed pos_x and pos_y columns for efficient spatial queries.
     * Only returns entities whose EntityType has a spatialConfig defined
     * and have valid position values stored.
     * 
     * @param mapId - The map to search in
     * @param x - Bounding box left edge
     * @param y - Bounding box top edge
     * @param width - Bounding box width
     * @param height - Bounding box height
     * @returns Array of entities within the bounds
     */
    findInBounds(mapId: string, x: number, y: number, width: number, height: number): Entity[] {
        const rows = this._db.getEntitiesInBounds(mapId, x, y, x + width, y + height);
        return rows.map(row => this._deserializeRow(row));
    }
    
    /**
     * Check if an entity exists in the database.
     * 
     * @param entityId - The entity ID to check
     * @returns True if the entity exists
     */
    exists(entityId: string): boolean {
        return this._db.getEntity(entityId) !== undefined;
    }
    
    /**
     * Get the count of entities for a map.
     * 
     * @param mapId - The map to count entities for
     * @returns Number of entities
     */
    countByMap(mapId: string): number {
        const rows = this._db.getEntitiesForMap(mapId);
        return rows.length;
    }
    
    /**
     * Get the raw serialized data for an entity.
     * Useful for debugging or custom processing.
     * 
     * @param entityId - The entity ID
     * @returns Serialized entity data or undefined
     */
    getSerializedData(entityId: string): SerializedEntityInstance | undefined {
        const row = this._db.getEntity(entityId);
        if (!row) return undefined;
        
        return {
            id: row.id,
            entityType: row.entity_type,
            parentId: row.parent_id ?? undefined,
            overrides: JSON.parse(row.overrides) as SerializedComponent[],
        };
    }
    
    /**
     * Deserialize an entity row from the database.
     */
    private _deserializeRow(row: EntityRow): Entity {
        const data: SerializedEntityInstance = {
            id: row.id,
            entityType: row.entity_type,
            parentId: row.parent_id ?? undefined,
            overrides: JSON.parse(row.overrides) as SerializedComponent[],
        };
        
        return deserializeEntityInstance(data);
    }
}

