import { SqliteDriver, BetterSqliteDriver, SqliteDriverOptions, BindableValue } from './drivers';
import { MapBounds, MapMetadata, MapRecord, MapRow, EntityRow, MapScopeKey, MapScopeRecord, MapScopeRow } from './types';

// Re-export types for backwards compatibility
export type { MapBounds, MapMetadata, MapRecord, EntityRow, MapScopeRecord } from './types';
export { MapScopeKey } from './types';

/**
 * Current schema version for migrations.
 */
const CURRENT_SCHEMA_VERSION = 3;

/**
 * MapDatabase manages the SQLite database for map and entity persistence.
 * 
 * Handles:
 * - Schema creation and migrations
 * - Map metadata operations
 * - Entity storage operations
 * 
 * @example
 * ```typescript
 * const db = new MapDatabase('./data/game.db');
 * 
 * // Create a map
 * db.createMap({
 *     id: 'map-1',
 *     name: 'Test Map',
 *     bounds: { x: 0, y: 0, width: 1000, height: 1000 }
 * });
 * 
 * // Get map
 * const map = db.getMap('map-1');
 * 
 * db.close();
 * ```
 */
export class MapDatabase {
    private _driver: SqliteDriver;
    
    /**
     * Create a new MapDatabase instance.
     * @param pathOrDriver - Path to database file or an existing SqliteDriver
     * @param options - Driver options (ignored if driver is provided)
     */
    constructor(pathOrDriver: string | SqliteDriver, options?: SqliteDriverOptions) {
        if (typeof pathOrDriver === 'string') {
            this._driver = new BetterSqliteDriver(pathOrDriver, options);
        } else {
            this._driver = pathOrDriver;
        }
        
        this._initializeSchema();
    }
    
    /**
     * Get the underlying driver for advanced operations.
     */
    // eslint-disable-next-line no-restricted-syntax
    get driver(): SqliteDriver {
        return this._driver;
    }
    
    /**
     * Close the database connection.
     */
    close(): void {
        this._driver.close();
    }
    
    // ============================================
    // Schema Management
    // ============================================
    
    /**
     * Initialize the database schema.
     */
    private _initializeSchema(): void {
        // Check current schema version
        const version = this._getSchemaVersion();
        
        if (version === 0) {
            // Fresh database - create all tables
            this._createSchema();
            this._setSchemaVersion(CURRENT_SCHEMA_VERSION);
        } else if (version < CURRENT_SCHEMA_VERSION) {
            // Run migrations
            this._runMigrations(version);
        }
    }
    
    /**
     * Get the current schema version.
     */
    private _getSchemaVersion(): number {
        try {
            const result = this._driver.prepare<{ version: number }>(
                'SELECT version FROM schema_version LIMIT 1'
            ).get();
            return result?.version ?? 0;
        } catch {
            // Table doesn't exist yet
            return 0;
        }
    }
    
    /**
     * Set the schema version.
     */
    private _setSchemaVersion(version: number): void {
        this._driver.exec(`
            CREATE TABLE IF NOT EXISTS schema_version (version INTEGER);
            DELETE FROM schema_version;
            INSERT INTO schema_version (version) VALUES (${version});
        `);
    }
    
    /**
     * Create the initial database schema.
     */
    private _createSchema(): void {
        this._driver.exec(`
            -- Map metadata table
            CREATE TABLE IF NOT EXISTS maps (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                version INTEGER DEFAULT 1,
                bounds TEXT NOT NULL,
                metadata TEXT,
                created_at INTEGER DEFAULT (strftime('%s', 'now')),
                updated_at INTEGER DEFAULT (strftime('%s', 'now'))
            );
            
            -- Entity storage table
            CREATE TABLE IF NOT EXISTS entities (
                id TEXT PRIMARY KEY,
                parent_id TEXT,
                entity_type TEXT NOT NULL,
                overrides TEXT NOT NULL,
                pos_x REAL,
                pos_y REAL,
                created_at INTEGER DEFAULT (strftime('%s', 'now')),
                updated_at INTEGER DEFAULT (strftime('%s', 'now'))
            );
            
            -- Map-entity relationship table
            CREATE TABLE IF NOT EXISTS map_entities (
                map_id TEXT NOT NULL,
                entity_id TEXT NOT NULL,
                PRIMARY KEY (map_id, entity_id),
                FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE,
                FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE CASCADE
            );
            
            -- Indexes
            CREATE INDEX IF NOT EXISTS idx_entity_type ON entities(entity_type);
            CREATE INDEX IF NOT EXISTS idx_entity_parent ON entities(parent_id);
            CREATE INDEX IF NOT EXISTS idx_entity_pos ON entities(pos_x, pos_y);
            CREATE INDEX IF NOT EXISTS idx_map_entities_map ON map_entities(map_id);
            CREATE INDEX IF NOT EXISTS idx_map_entities_entity ON map_entities(entity_id);

            -- Map scope component storage
            CREATE TABLE IF NOT EXISTS map_scopes (
                map_id TEXT NOT NULL,
                scope_key TEXT NOT NULL DEFAULT 'primary',
                scope_entity_id TEXT,
                components TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER DEFAULT (strftime('%s', 'now')),
                updated_at INTEGER DEFAULT (strftime('%s', 'now')),
                PRIMARY KEY (map_id, scope_key),
                FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE
            );
        `);
    }
    
    /**
     * Run migrations from the given version to current.
     */
    private _runMigrations(fromVersion: number): void {
        // Migration: v1 -> v2 (add spatial columns)
        if (fromVersion < 2) {
            this._migrateV1ToV2();
        }
        if (fromVersion < 3) {
            this._migrateV2ToV3();
        }
        
        this._setSchemaVersion(CURRENT_SCHEMA_VERSION);
    }
    
    /**
     * Migration from v1 to v2: Add pos_x and pos_y columns for spatial indexing.
     */
    private _migrateV1ToV2(): void {
        this._driver.exec(`
            ALTER TABLE entities ADD COLUMN pos_x REAL;
            ALTER TABLE entities ADD COLUMN pos_y REAL;
            CREATE INDEX IF NOT EXISTS idx_entity_pos ON entities(pos_x, pos_y);
        `);
    }

    /**
     * Migration from v2 to v3: Add map_scopes table for scope component storage.
     */
    private _migrateV2ToV3(): void {
        this._driver.exec(`
            CREATE TABLE IF NOT EXISTS map_scopes (
                map_id TEXT NOT NULL,
                scope_key TEXT NOT NULL DEFAULT 'primary',
                scope_entity_id TEXT,
                components TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER DEFAULT (strftime('%s', 'now')),
                updated_at INTEGER DEFAULT (strftime('%s', 'now')),
                PRIMARY KEY (map_id, scope_key),
                FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE
            );
        `);
    }
    
    // ============================================
    // Map Operations
    // ============================================
    
    /**
     * Create a new map.
     */
    createMap(params: {
        id: string;
        name: string;
        bounds: MapBounds;
        metadata?: MapMetadata;
    }): void {
        const now = Math.floor(Date.now() / 1000);
        
        this._driver.prepare(`
            INSERT INTO maps (id, name, version, bounds, metadata, created_at, updated_at)
            VALUES (?, ?, 1, ?, ?, ?, ?)
        `).run(
            params.id,
            params.name,
            JSON.stringify(params.bounds),
            params.metadata ? JSON.stringify(params.metadata) : null,
            now,
            now
        );
    }
    
    /**
     * Get a map by ID.
     */
    getMap(mapId: string): MapRecord | undefined {
        const row = this._driver.prepare<MapRow>(`
            SELECT id, name, version, bounds, metadata, created_at, updated_at
            FROM maps WHERE id = ?
        `).get(mapId);
        
        if (!row) return undefined;
        
        return this._parseMapRow(row);
    }
    
    /**
     * Get all maps.
     */
    getAllMaps(): MapRecord[] {
        const rows = this._driver.prepare<MapRow>(`
            SELECT id, name, version, bounds, metadata, created_at, updated_at
            FROM maps ORDER BY name
        `).all();
        
        return rows.map(row => this._parseMapRow(row));
    }
    
    /**
     * Update a map's metadata.
     */
    updateMap(mapId: string, updates: {
        name?: string;
        bounds?: MapBounds;
        metadata?: MapMetadata;
    }): void {
        const now = Math.floor(Date.now() / 1000);
        const setClauses: string[] = ['updated_at = ?'];
        const params: BindableValue[] = [now];
        
        if (updates.name !== undefined) {
            setClauses.push('name = ?');
            params.push(updates.name);
        }
        if (updates.bounds !== undefined) {
            setClauses.push('bounds = ?');
            params.push(JSON.stringify(updates.bounds));
        }
        if (updates.metadata !== undefined) {
            setClauses.push('metadata = ?');
            params.push(JSON.stringify(updates.metadata));
        }
        
        // Increment version on update
        setClauses.push('version = version + 1');
        
        params.push(mapId);
        
        this._driver.prepare(`
            UPDATE maps SET ${setClauses.join(', ')} WHERE id = ?
        `).run(...params);
    }
    
    /**
     * Delete a map and all its entities.
     */
    deleteMap(mapId: string): void {
        this._driver.transaction(() => {
            // Get all entity IDs for this map
            const entityIds = this._driver.prepare<{ entity_id: string }>(`
                SELECT entity_id FROM map_entities WHERE map_id = ?
            `).all(mapId);
            
            // Delete entities
            for (const { entity_id } of entityIds) {
                this._driver.prepare('DELETE FROM entities WHERE id = ?').run(entity_id);
            }
            
            // Delete map (cascade will handle map_entities)
            this._driver.prepare('DELETE FROM maps WHERE id = ?').run(mapId);
        });
    }
    
    /**
     * Check if a map exists.
     */
    mapExists(mapId: string): boolean {
        const result = this._driver.prepare<{ count: number }>(`
            SELECT COUNT(*) as count FROM maps WHERE id = ?
        `).get(mapId);
        return (result?.count ?? 0) > 0;
    }
    
    // ============================================
    // Entity Operations (Low-level)
    // ============================================
    
    /**
     * Insert or update an entity.
     */
    upsertEntity(entity: {
        id: string;
        parentId: string | null;
        entityType: string;
        overrides: string;  // JSON string
        posX?: number | null;
        posY?: number | null;
    }): void {
        const now = Math.floor(Date.now() / 1000);
        
        this._driver.prepare(`
            INSERT INTO entities (id, parent_id, entity_type, overrides, pos_x, pos_y, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                parent_id = excluded.parent_id,
                entity_type = excluded.entity_type,
                overrides = excluded.overrides,
                pos_x = excluded.pos_x,
                pos_y = excluded.pos_y,
                updated_at = excluded.updated_at
        `).run(
            entity.id,
            entity.parentId,
            entity.entityType,
            entity.overrides,
            entity.posX ?? null,
            entity.posY ?? null,
            now,
            now
        );
    }
    
    /**
     * Link an entity to a map.
     */
    linkEntityToMap(mapId: string, entityId: string): void {
        this._driver.prepare(`
            INSERT OR IGNORE INTO map_entities (map_id, entity_id)
            VALUES (?, ?)
        `).run(mapId, entityId);
    }
    
    /**
     * Get an entity by ID.
     */
    getEntity(entityId: string): EntityRow | undefined {
        return this._driver.prepare<EntityRow>(`
            SELECT id, parent_id, entity_type, overrides, pos_x, pos_y, created_at, updated_at
            FROM entities WHERE id = ?
        `).get(entityId);
    }
    
    /**
     * Get all entities for a map.
     */
    getEntitiesForMap(mapId: string): EntityRow[] {
        return this._driver.prepare<EntityRow>(`
            SELECT e.id, e.parent_id, e.entity_type, e.overrides, e.pos_x, e.pos_y, e.created_at, e.updated_at
            FROM entities e
            JOIN map_entities me ON e.id = me.entity_id
            WHERE me.map_id = ?
        `).all(mapId);
    }
    
    /**
     * Get entities by type for a map.
     */
    getEntitiesByType(mapId: string, entityType: string): EntityRow[] {
        return this._driver.prepare<EntityRow>(`
            SELECT e.id, e.parent_id, e.entity_type, e.overrides, e.pos_x, e.pos_y, e.created_at, e.updated_at
            FROM entities e
            JOIN map_entities me ON e.id = me.entity_id
            WHERE me.map_id = ? AND e.entity_type = ?
        `).all(mapId, entityType);
    }
    
    /**
     * Get entities within a bounding box using indexed spatial columns.
     * Only returns entities that have pos_x and pos_y set.
     */
    getEntitiesInBounds(
        mapId: string, 
        minX: number, 
        minY: number, 
        maxX: number, 
        maxY: number
    ): EntityRow[] {
        return this._driver.prepare<EntityRow>(`
            SELECT e.id, e.parent_id, e.entity_type, e.overrides, e.pos_x, e.pos_y, e.created_at, e.updated_at
            FROM entities e
            JOIN map_entities me ON e.id = me.entity_id
            WHERE me.map_id = ?
              AND e.pos_x IS NOT NULL
              AND e.pos_y IS NOT NULL
              AND e.pos_x >= ? AND e.pos_x <= ?
              AND e.pos_y >= ? AND e.pos_y <= ?
        `).all(mapId, minX, maxX, minY, maxY);
    }
    
    /**
     * Delete an entity.
     */
    deleteEntity(entityId: string): void {
        this._driver.prepare('DELETE FROM entities WHERE id = ?').run(entityId);
    }
    
    /**
     * Delete all entities for a map.
     */
    deleteEntitiesForMap(mapId: string): void {
        this._driver.transaction(() => {
            const entityIds = this._driver.prepare<{ entity_id: string }>(`
                SELECT entity_id FROM map_entities WHERE map_id = ?
            `).all(mapId);
            
            for (const { entity_id } of entityIds) {
                this._driver.prepare('DELETE FROM entities WHERE id = ?').run(entity_id);
            }
        });
    }

    // ============================================
    // Map Scope Operations
    // ============================================

    upsertMapScope(scope: {
        mapId: string;
        scopeKey: MapScopeKey;
        scopeEntityId: string | null;
        components: string;
    }): void {
        const now = Math.floor(Date.now() / 1000);

        this._driver.prepare(`
            INSERT INTO map_scopes (map_id, scope_key, scope_entity_id, components, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(map_id, scope_key) DO UPDATE SET
                scope_entity_id = excluded.scope_entity_id,
                components = excluded.components,
                updated_at = excluded.updated_at
        `).run(
            scope.mapId,
            scope.scopeKey,
            scope.scopeEntityId,
            scope.components,
            now,
            now,
        );
    }

    getMapScope(mapId: string, scopeKey: MapScopeKey): MapScopeRecord | undefined {
        const row = this._driver.prepare<MapScopeRow>(`
            SELECT map_id, scope_key, scope_entity_id, components, created_at, updated_at
            FROM map_scopes
            WHERE map_id = ? AND scope_key = ?
        `).get(mapId, scopeKey);

        if (!row) {
            return undefined;
        }

        return this._parseMapScopeRow(row);
    }

    deleteMapScopesForMap(mapId: string): void {
        this._driver.prepare('DELETE FROM map_scopes WHERE map_id = ?').run(mapId);
    }
    
    // ============================================
    // Helpers
    // ============================================
    
    /**
     * Parse a map row from SQLite into a MapRecord.
     */
    private _parseMapRow(row: MapRow): MapRecord {
        return {
            id: row.id,
            name: row.name,
            version: row.version,
            bounds: JSON.parse(row.bounds) as MapBounds,
            metadata: row.metadata ? JSON.parse(row.metadata) as MapMetadata : null,
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    }

    private _parseMapScopeRow(row: MapScopeRow): MapScopeRecord {
        return {
            mapId: row.map_id,
            scopeKey: row.scope_key as MapScopeKey,
            scopeEntityId: row.scope_entity_id,
            components: JSON.parse(row.components),
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    }
}

