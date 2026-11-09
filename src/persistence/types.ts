/**
 * Types for map persistence.
 * 
 * These types are used by MapDatabase, EntityRepository, and MapLoader
 * for database records and serialization.
 */

import type { SerializedComponent } from '../serialization/types';

/**
 * Map bounds stored as JSON in the database.
 */
export type MapBounds = {
    x: number;
    y: number;
    width: number;
    height: number;
};

/**
 * Map metadata stored as JSON in the database.
 */
export type MapMetadata = {
    author?: string;
    description?: string;
    tags?: string[];
    [key: string]: unknown;
};

/** Registry key for a persisted map scope row */
export enum MapScopeKey {
    Primary = 'primary',
}

/**
 * Map record from the database.
 */
export type MapRecord = {
    id: string;
    name: string;
    version: number;
    bounds: MapBounds;
    metadata: MapMetadata | null;
    created_at: number;
    updated_at: number;
};

/**
 * Persisted scope configuration for a map.
 */
export type MapScopeRecord = {
    mapId: string;
    scopeKey: MapScopeKey;
    scopeEntityId: string | null;
    components: SerializedComponent[];
    created_at: number;
    updated_at: number;
};

/**
 * Raw map row from SQLite (JSON columns as strings).
 * @internal Used by MapDatabase for parsing.
 */
export type MapRow = {
    id: string;
    name: string;
    version: number;
    bounds: string;
    metadata: string | null;
    created_at: number;
    updated_at: number;
};

/**
 * Raw map_scopes row from SQLite.
 * @internal Used by MapDatabase for parsing.
 */
export type MapScopeRow = {
    map_id: string;
    scope_key: string;
    scope_entity_id: string | null;
    components: string;
    created_at: number;
    updated_at: number;
};

/**
 * Entity record row from the database.
 */
export type EntityRow = {
    id: string;
    parent_id: string | null;
    entity_type: string;
    overrides: string;  // JSON string
    pos_x: number | null;
    pos_y: number | null;
    created_at: number;
    updated_at: number;
};

