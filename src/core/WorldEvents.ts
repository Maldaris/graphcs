import { Entity } from './Entity';
import { EntityId } from '../utils/EntityId';
import { MapBounds } from '../persistence/types';

/**
 * Event emitted when an entity is registered with the World
 */
export class EntityCreatedEvent {
  constructor(
    public readonly entity: Entity
  ) {}
}

/**
 * Event emitted when an entity is removed from the World
 */
export class EntityRemovedEvent {
  constructor(
    public readonly entityId: EntityId,
    public readonly entity: Entity
  ) {}
}

/**
 * Event emitted when an entity's parent changes
 */
export class EntityMovedEvent {
  constructor(
    public readonly entity: Entity,
    public readonly oldParentId: EntityId | null,
    public readonly newParentId: EntityId | null
  ) {}
}

/**
 * Event emitted when a map has been loaded into the World.
 * Dispatched after all entities are registered and before the first tick.
 */
export class MapLoadedEvent {
  constructor(
    /** The ID of the loaded map */
    public readonly mapId: string,
    /** The name of the loaded map */
    public readonly mapName: string,
    /** The bounds of the loaded map */
    public readonly bounds: MapBounds
  ) {}
}

/**
 * Event emitted when a map is unloaded from the World.
 * Dispatched after onMapUnload hooks but before entities are removed.
 */
export class MapUnloadedEvent {
  constructor(
    /** The ID of the unloaded map */
    public readonly mapId: string
  ) {}
}

/**
 * Event emitted when a component is removed from an entity.
 * Used by NetworkHost to track component removals for replication.
 */
export class ComponentRemovedEvent {
  constructor(
    /** The ID of the entity the component was removed from */
    public readonly entityId: EntityId,
    /** The type name of the removed component */
    public readonly componentType: string
  ) {}
}
