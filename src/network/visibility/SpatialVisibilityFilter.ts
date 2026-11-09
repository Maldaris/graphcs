/**
 * Spatial visibility filter for camera-based entity filtering.
 * 
 * This filter determines which entities are visible to each client based on
 * their main entity's position and the configured viewport bounds.
 * 
 * Key design principle: This filter does NOT track which entities each client
 * has seen. It only performs spatial filtering. The client-side resync mechanism
 * handles any edge cases (cleanup timing, network issues, etc.).
 */

import { Entity } from '../../core/Entity';
import { World } from '../../core/World';
import { EntityId } from '../../utils/EntityId';
import { ClientRefComponent } from '../../components/ClientRef';
import { PositionComponent } from '../../components/Position';
import { SpatialProjection } from '../../projections/SpatialProjection';
import { 
  CameraViewportConfig, 
  getVisibilityBounds, 
  isPointInBounds 
} from './types';

/**
 * Interface for visibility filtering.
 * Used by StateChannel to filter entities before sending to clients.
 */
export interface VisibilityFilter {
  /**
   * Check if an entity is visible to a specific client.
   * @param entityId The entity to check
   * @param clientId The client to check visibility for
   * @returns true if the entity should be visible to the client
   */
  isEntityVisibleToClient(entityId: EntityId, clientId: string): boolean;
  
  /**
   * Filter a map of entities to only those visible to a client.
   * @param entities Map of entities to filter
   * @param clientId The client to filter for
   * @returns Filtered map containing only visible entities
   */
  filterEntitiesForClient(
    entities: Map<EntityId, Entity>, 
    clientId: string
  ): Map<EntityId, Entity>;
}

/**
 * Spatial visibility filter implementation.
 * 
 * Filters entities based on their distance from each client's main entity
 * (the entity with ClientRefComponent matching the client's ID).
 * 
 * @example
 * ```typescript
 * const filter = new SpatialVisibilityFilter(world, {
 *   viewportWidth: 800,
 *   viewportHeight: 600,
 *   bufferSize: 100,
 *   zoom: 1.0,
 * });
 * 
 * // Filter dirty entities for a client
 * const visible = filter.filterEntitiesForClient(dirtyEntities, clientId);
 * ```
 */
export class SpatialVisibilityFilter implements VisibilityFilter {
  private _world: World;
  private _config: CameraViewportConfig;
  
  /** Cache of client ID -> main entity ID for fast lookup */
  private _clientEntityCache: Map<string, EntityId> = new Map();
  
  /** Cache invalidation counter - cleared periodically */
  private _cacheInvalidationCounter = 0;
  private static readonly CACHE_INVALIDATION_INTERVAL = 100;

  constructor(world: World, config: CameraViewportConfig) {
    this._world = world;
    this._config = config;
  }

  /**
   * Update the viewport configuration.
   * Call this when zoom or viewport size changes.
   */
  updateConfig(config: Partial<CameraViewportConfig>): void {
    this._config = { ...this._config, ...config };
  }

  /**
   * Get the current configuration.
   */
  getConfig(): CameraViewportConfig {
    return { ...this._config };
  }

  /**
   * Check if an entity is visible to a specific client.
   */
  isEntityVisibleToClient(entityId: EntityId, clientId: string): boolean {
    const clientEntity = this.getClientMainEntity(clientId);
    if (!clientEntity) {
      return true;
    }

    const entity = this._world.getEntities().get(entityId);
    if (!entity) {
      return false;
    }

    if (!this.isInSameScope(clientEntity, entity)) {
      return false;
    }

    if (this.isSlottedOnClientInventory(entity, clientId)) {
      return true;
    }

    const clientPosition = this.getEffectivePosition(clientEntity);
    if (!clientPosition) {
      return true;
    }

    const entityPosition = this.getEffectivePosition(entity);
    if (!entityPosition) {
      return true;
    }

    const bounds = getVisibilityBounds(this._config, clientPosition.x, clientPosition.y);
    return isPointInBounds(entityPosition.x, entityPosition.y, bounds);
  }

  /**
   * Filter a map of entities to only those visible to a client.
   */
  filterEntitiesForClient(
    entities: Map<EntityId, Entity>,
    clientId: string
  ): Map<EntityId, Entity> {
    const clientEntity = this.getClientMainEntity(clientId);
    
    if (!clientEntity) {
      return entities;
    }

    const clientPosition = this.getEffectivePosition(clientEntity);
    const bounds = clientPosition
      ? getVisibilityBounds(this._config, clientPosition.x, clientPosition.y)
      : null;
    const visible = new Map<EntityId, Entity>();

    for (const [entityId, entity] of entities) {
      if (!this.isInSameScope(clientEntity, entity)) {
        continue;
      }

      if (this.isSlottedOnClientInventory(entity, clientId)) {
        visible.set(entityId, entity);
        continue;
      }

      const entityPosition = this.getEffectivePosition(entity);
      
      if (!entityPosition || !bounds) {
        visible.set(entityId, entity);
        continue;
      }

      if (isPointInBounds(entityPosition.x, entityPosition.y, bounds)) {
        visible.set(entityId, entity);
      }
    }

    return visible;
  }

  /**
   * Check whether two entities share the same simulation scope.
   */
  isInSameScope(clientEntity: Entity, entity: Entity): boolean {
    const clientScope = Entity.findNearestScopeEntity(clientEntity);
    const entityScope = Entity.findNearestScopeEntity(entity);
    if (!clientScope || !entityScope) {
      return true;
    }
    return clientScope.id === entityScope.id;
  }

  /**
   * Get the main player entity for a connected client.
   */
  getClientMainEntity(clientId: string): Entity | null {
    this._cacheInvalidationCounter++;
    if (this._cacheInvalidationCounter >= SpatialVisibilityFilter.CACHE_INVALIDATION_INTERVAL) {
      this._clientEntityCache.clear();
      this._cacheInvalidationCounter = 0;
    }

    const cachedEntityId = this._clientEntityCache.get(clientId);
    if (cachedEntityId) {
      const entity = this._world.getEntities().get(cachedEntityId);
      if (entity) {
        return entity;
      }
    }

    for (const entity of this._world.getEntities().values()) {
      const clientRef = entity.getComponent(ClientRefComponent);
      if (clientRef?.clientId === clientId) {
        this._clientEntityCache.set(clientId, entity.id);
        return entity;
      }
    }

    const componentIndex = this._world.getComponentIndex();
    for (const entityId of componentIndex.getEntitiesWith(ClientRefComponent)) {
      const entity = this._world.getEntities().get(entityId);
      if (!entity) continue;
      const clientRef = entity.getComponent(ClientRefComponent);
      if (clientRef?.clientId === clientId) {
        this._clientEntityCache.set(clientId, entity.id);
        return entity;
      }
    }

    return null;
  }

  /**
   * Get the position of a client's main entity.
   */
  private getClientPosition(clientId: string): { x: number; y: number } | null {
    const mainEntity = this.getClientMainEntity(clientId);
    if (!mainEntity) {
      return null;
    }

    const pos = mainEntity.getComponent(PositionComponent);
    return pos ? { x: pos.x, y: pos.y } : null;
  }

  /**
   * Get the effective position of an entity for visibility checks.
   * Slotted inventory items inherit their container's position so equipment
   * is not filtered out when it still carries a stale world PositionComponent.
   */
  private getEffectivePosition(entity: Entity): { x: number; y: number } | null {
    if (entity.parent) {
      const slotId = entity.parent.getSlotForChild(entity);
      if (slotId) {
        return this.getEffectivePosition(entity.parent);
      }
    }

    const pos = entity.getComponent(PositionComponent);
    if (pos) {
      return { x: pos.x, y: pos.y };
    }

    if (entity.parent) {
      return this.getEffectivePosition(entity.parent);
    }

    return null;
  }

  /**
   * Inventory slot contents are always visible to the owning client.
   */
  private isSlottedOnClientInventory(entity: Entity, clientId: string): boolean {
    const parent = entity.parent;
    if (!parent) {
      return false;
    }

    if (!parent.getSlotForChild(entity)) {
      return false;
    }

    const clientRef = parent.getComponent(ClientRefComponent);
    return clientRef?.clientId === clientId;
  }

  /**
   * Clear the client entity cache.
   * Call this when client entities are added/removed.
   */
  clearCache(): void {
    this._clientEntityCache.clear();
    this._cacheInvalidationCounter = 0;
  }

  /**
   * Builder for SpatialVisibilityFilter.
   */
  static Builder = class {
    _world: World | null = null;
    _viewportWidth = 800;
    _viewportHeight = 600;
    _bufferSize = 100;
    _zoom = 1.0;

    static create() { return new this(); }

    withWorld(world: World) { this._world = world; return this; }
    withViewportWidth(width: number) { this._viewportWidth = width; return this; }
    withViewportHeight(height: number) { this._viewportHeight = height; return this; }
    withBufferSize(size: number) { this._bufferSize = size; return this; }
    withZoom(zoom: number) { this._zoom = zoom; return this; }
    
    withConfig(config: CameraViewportConfig) {
      this._viewportWidth = config.viewportWidth;
      this._viewportHeight = config.viewportHeight;
      this._bufferSize = config.bufferSize;
      this._zoom = config.zoom;
      return this;
    }

    build(): SpatialVisibilityFilter {
      if (!this._world) {
        throw new Error('World is required for SpatialVisibilityFilter');
      }
      return new SpatialVisibilityFilter(this._world, {
        viewportWidth: this._viewportWidth,
        viewportHeight: this._viewportHeight,
        bufferSize: this._bufferSize,
        zoom: this._zoom,
      });
    }
  };
}
