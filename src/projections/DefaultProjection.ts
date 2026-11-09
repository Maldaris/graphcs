import { Entity } from '../core/Entity';
import { DirtyFlag } from '../core/DirtyFlag';
import { EntityId } from '../utils/EntityId';
import { BaseProjection, EntityWalk } from './Projection';
import { HierarchicalEntityWalk } from './walks/HierarchicalEntityWalk';

/**
 * A default projection that uses a hierarchical traversal of the entity tree.
 * This serves as a fallback for systems that don't specify a projection.
 */
export class DefaultProjection extends BaseProjection {
  private _rootEntity: Entity;
  
  /**
   * Create a new default projection
   * @param rootEntity The root entity of the hierarchy
   */
  constructor(rootEntity: Entity) {
    super(DirtyFlag.ALL);
    this._rootEntity = rootEntity;
  }
  
  /**
   * Get a hierarchical entity walk starting from the root
   * @param entityLookup Map of all entities by ID
   * @param dirtyFlags Optional filter for dirty flags
   * @returns An EntityWalk for traversing the hierarchy
   */
  getEntityWalk(
    entityLookup: Map<EntityId, Entity>,
    dirtyFlags?: DirtyFlag
  ): EntityWalk {
    return new HierarchicalEntityWalk(this._rootEntity, entityLookup, dirtyFlags);
  }
  
  /**
   * Update tracking for an entity (no-op for default projection)
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  updateEntity(entity: Entity): void {
    // Default projection doesn't track anything
  }
  
  /**
   * Remove an entity from tracking (no-op for default projection)
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  removeEntity(entityId: EntityId): void {
    // Default projection doesn't track anything
  }
  
  /**
   * Clear the projection (no-op for default projection)
   */
  clear(): void {
    // Default projection doesn't track anything
  }
} 