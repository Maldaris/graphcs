import { Entity } from '../core/Entity';
import { DirtyFlag } from '../core/DirtyFlag';
import { EntityId } from '../utils/EntityId';

/**
 * Result returned when walking through entities
 */
export interface EntityWalkResult {
  entity: Entity | null;
  done: boolean;
}

/**
 * Interface for an entity iterator that provides a "walk" through entities
 * in a projection-specific order
 */
export interface EntityWalk {
  /**
   * Get the next entity in the walk
   * @returns The next entity and a done flag
   */
  next(): EntityWalkResult;

  /**
   * Make the walk iterable so it can be used in for...of loops
   */
  [Symbol.iterator](): Iterator<EntityWalkResult>;
}

/**
 * Type for projection class constructors.
 * Used for class-based projection lookups.
 */
export type ProjectionClass<T extends Projection = Projection> = new (...args: any[]) => T;

/**
 * Base interface for projections - specialized views of entity data
 * optimized for specific access patterns
 */
export interface Projection {
  /**
   * Dirty flags this projection is interested in
   */
  readonly interestedFlags: number;
  
  /**
   * Update the projection with an entity's data
   * @param entity The entity to update in the projection
   */
  updateEntity(entity: Entity): void;
  
  /**
   * Remove an entity from the projection
   * @param entityId The ID of the entity to remove
   */
  removeEntity(entityId: EntityId): void;
  
  /**
   * Clear the entire projection
   */
  clear(): void;
  
  /**
   * Get an iterator that walks through relevant entities in this projection
   * @param entityLookup Map of all entities by ID for resolving references
   * @param dirtyFlags Optional filter for dirty flags
   * @returns An EntityWalk iterator
   */
  getEntityWalk(
    entityLookup: Map<EntityId, Entity>,
    dirtyFlags?: DirtyFlag
  ): EntityWalk;
}

/**
 * Abstract base class for projections with common functionality
 */
export abstract class BaseProjection implements Projection {
  /**
   * Create a new projection
   * @param interestedFlags The dirty flags this projection cares about
   */
  constructor(
    public readonly interestedFlags: number
  ) {}
  
  /**
   * Check if this projection is interested in an entity
   * @param entity The entity to check
   * @returns True if the projection is interested in the entity
   */
  protected isInterested(entity: Entity): boolean {
    return (entity.dirtyFlags & this.interestedFlags) !== 0;
  }
  
  /**
   * Abstract methods to be implemented by derived classes
   */
  abstract updateEntity(entity: Entity): void;
  abstract removeEntity(entityId: EntityId): void;
  abstract clear(): void;
  abstract getEntityWalk(
    entityLookup: Map<EntityId, Entity>,
    dirtyFlags?: DirtyFlag
  ): EntityWalk;
} 