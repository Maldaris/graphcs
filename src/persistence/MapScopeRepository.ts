import { Entity } from '../core/Entity';
import { MapDatabase } from './MapDatabase';
import { serializeScopeComponents, hydrateScopeComponents } from './scopeSerdes';
import { MapScopeKey, type MapScopeRecord } from './types';

/**
 * Repository for map scope component persistence.
 */
export class MapScopeRepository {
    private _db: MapDatabase;

    constructor(db: MapDatabase) {
        this._db = db;
    }

    saveScope(mapId: string, scopeKey: MapScopeKey, scopeEntity: Entity): void {
        const components = serializeScopeComponents(scopeEntity);
        this._db.upsertMapScope({
            mapId,
            scopeKey,
            scopeEntityId: scopeEntity.id,
            components: JSON.stringify(components),
        });
    }

    loadScope(mapId: string, scopeKey: MapScopeKey): MapScopeRecord | undefined {
        return this._db.getMapScope(mapId, scopeKey);
    }

    deleteScopesForMap(mapId: string): void {
        this._db.deleteMapScopesForMap(mapId);
    }

    hydrateScope(scopeEntity: Entity, record: MapScopeRecord): void {
        hydrateScopeComponents(scopeEntity, record.components);
    }
}
