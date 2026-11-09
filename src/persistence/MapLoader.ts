import { World } from '../core/World';
import { Entity } from '../core/Entity';
import { ScopeEntity } from '../core/ScopeEntity';
import { MapDatabase, MapRecord } from './MapDatabase';
import { EntityRepository } from './EntityRepository';
import { MapScopeRepository } from './MapScopeRepository';
import { MapScopeKey } from './types';
import { MapLoadedEvent, MapUnloadedEvent } from '../core/WorldEvents';

/**
 * Orchestrates loading and unloading maps into a World.
 * 
 * MapLoader handles the complete map lifecycle:
 * 1. Loading map metadata from the database
 * 2. Clearing existing entities from the world
 * 3. Loading and registering entities from the database
 * 4. Calling onMapLoad hooks on all systems
 * 5. Dispatching MapLoadedEvent
 * 
 * @example
 * ```typescript
 * const db = new MapDatabase('./data/game.db');
 * const loader = new MapLoader(db);
 * 
 * // Load a map
 * await loader.load('map-1', world);
 * 
 * // Later, unload and switch maps
 * await loader.unload('map-1', world);
 * await loader.load('map-2', world);
 * ```
 */
export class MapLoader {
    private _db: MapDatabase;
    private _entityRepo: EntityRepository;
    private _scopeRepo: MapScopeRepository;
    
    /**
     * Create a new MapLoader.
     * @param db - The MapDatabase for map metadata and entity storage
     * @param entityRepo - Optional EntityRepository (created if not provided)
     * @param scopeRepo - Optional MapScopeRepository (created if not provided)
     */
    constructor(
        db: MapDatabase,
        entityRepo?: EntityRepository,
        scopeRepo?: MapScopeRepository,
    ) {
        this._db = db;
        this._entityRepo = entityRepo ?? new EntityRepository(db);
        this._scopeRepo = scopeRepo ?? new MapScopeRepository(db);
    }
    
    /**
     * Get the EntityRepository used by this loader.
     */
    // eslint-disable-next-line no-restricted-syntax
    get entityRepository(): EntityRepository {
        return this._entityRepo;
    }

    /**
     * Get the MapScopeRepository used by this loader.
     */
    // eslint-disable-next-line no-restricted-syntax
    get scopeRepository(): MapScopeRepository {
        return this._scopeRepo;
    }
    
    /**
     * Get the MapDatabase used by this loader.
     */
    // eslint-disable-next-line no-restricted-syntax
    get database(): MapDatabase {
        return this._db;
    }
    
    /**
     * Load a map into the World.
     * 
     * This method:
     * 1. Loads map metadata from the database
     * 2. Clears existing entities from the world
     * 3. Loads and registers all entities for the map
     * 4. Restores parent-child relationships
     * 5. Calls onMapLoad hooks on all registered systems
     * 6. Dispatches MapLoadedEvent
     * 
     * @param mapId - The ID of the map to load
     * @param world - The World to load entities into
     * @throws Error if the map is not found
     */
    async load(mapId: string, world: World, targetScope?: ScopeEntity): Promise<MapRecord> {
        // 1. Load map metadata
        const map = this._db.getMap(mapId);
        if (!map) {
            throw new Error(`Map not found: ${mapId}`);
        }

        const scope = targetScope ?? world.getRootScope();
        
        // 2. Clear existing entities in target scope only
        scope.clearScopeEntities();
        
        // 3. Load entities with parent relationship data
        const { entities, parentMap } = this._entityRepo.loadByMapWithParents(mapId);
        
        // First pass: register all entities under the target scope
        for (const entity of entities) {
            world.registerEntity(entity, scope);
        }
        
        // 4. Second pass: restore parent relationships
        const rootId = world.getRoot().id;
        const scopeIsNotRoot = scope.id !== rootId;
        for (const entity of entities) {
            let parentId = parentMap.get(entity.id);
            // Legacy maps parent top-level content to root; remap to target scope
            if (scopeIsNotRoot && parentId === rootId) {
                parentId = scope.id;
            }
            if (parentId && parentId !== scope.id) {
                world.moveEntity(entity.id, parentId);
            }
        }
        
        // 4b. Update projections for all loaded entities
        scope.updateProjectionsForEntities(entities);

        // 4c. Hydrate scope components when loading into a scope entity
        if (Entity.isScopeEntity(scope)) {
            const scopeRecord = this._scopeRepo.loadScope(mapId, MapScopeKey.Primary);
            if (scopeRecord && scopeRecord.components.length > 0) {
                this._scopeRepo.hydrateScope(scope, scopeRecord);
            }
        }
        
        // 5. Call onMapLoad hooks on scope systems
        const executor = scope.getExecutor();
        const systems = scope.getSystems();
        
        for (const system of systems) {
            if (system.onMapLoad) {
                await system.onMapLoad(mapId, executor);
            }
        }
        
        // Execute any operations queued by onMapLoad hooks
        const dirtyEntities = await executor.executeOperations();
        for (const [entityId, flags] of dirtyEntities.entries()) {
            const entity = world.getEntity(entityId);
            if (entity) {
                entity.markDirty(flags);
            }
        }
        
        // 6. Dispatch MapLoadedEvent
        world.emit(MapLoadedEvent, mapId, map.name, map.bounds);
        
        return map;
    }
    
    /**
     * Unload a map from the World.
     * 
     * This method:
     * 1. Calls onMapUnload hooks on all registered systems
     * 2. Dispatches MapUnloadedEvent
     * 3. Clears all entities from the world
     * 
     * @param mapId - The ID of the map to unload
     * @param world - The World to unload from
     */
    async unload(mapId: string, world: World): Promise<void> {
        // 1. Call onMapUnload hooks on all systems
        const executor = world.getExecutor();
        const systems = world.getSystems();
        
        for (const system of systems) {
            if (system.onMapUnload) {
                await system.onMapUnload(mapId, executor);
            }
        }
        
        // Execute any operations queued by onMapUnload hooks
        await executor.executeOperations();
        
        // 2. Dispatch MapUnloadedEvent
        world.emit(MapUnloadedEvent, mapId);
        
        // 3. Clear all entities
        world.clear();
    }
    
    /**
     * Save all entities in the World to a map.
     * 
     * This synchronizes the database to match the world exactly:
     * - Saves/updates all entities currently in the world
     * - Deletes any entities in the database that are no longer in the world
     * - Optionally persists @Networked components on the map scope entity
     * 
     * @param mapId - The ID of the map to save to
     * @param world - The World to save entities from
     * @param mapScope - Optional map scope whose components are persisted separately
     */
    saveWorldToMap(mapId: string, world: World, mapScope?: ScopeEntity): void {
        if (mapScope) {
            this._scopeRepo.saveScope(mapId, MapScopeKey.Primary, mapScope);
        }

        // Get all non-root, non-scope entities
        const entities = Array.from(world.getEntities().values()).filter(
            entity =>
                entity.id !== world.getRoot().id &&
                !Entity.isScopeEntity(entity),
        );
        
        const rootId = world.getRoot().id;
        const resolveParentId =
            mapScope && mapScope.id !== rootId
                ? (parentId: string | null) =>
                      parentId === rootId ? mapScope.id : parentId
                : undefined;

        this._entityRepo.syncToMap(entities, mapId, resolveParentId);
    }
    
    /**
     * Check if a map exists in the database.
     * 
     * @param mapId - The map ID to check
     * @returns True if the map exists
     */
    mapExists(mapId: string): boolean {
        return this._db.mapExists(mapId);
    }
    
    /**
     * Get map metadata without loading the map.
     * 
     * @param mapId - The map ID
     * @returns Map record or undefined
     */
    getMapInfo(mapId: string): MapRecord | undefined {
        return this._db.getMap(mapId);
    }
    
    /**
     * Get all available maps.
     * 
     * @returns Array of map records
     */
    getAllMaps(): MapRecord[] {
        return this._db.getAllMaps();
    }

    /**
     * Check whether a map has persisted scope components.
     */
    hasScopeComponents(mapId: string, scopeKey: MapScopeKey = MapScopeKey.Primary): boolean {
        const record = this._scopeRepo.loadScope(mapId, scopeKey);
        return record !== undefined && record.components.length > 0;
    }
}
