import { Entity } from '../../core/Entity';
import { EntityId } from '../../utils/EntityId';
import { DirtyFlag } from '../../core/DirtyFlag';
import { EntityWalk, EntityWalkResult } from '../Projection';

/**
 * Implementation of EntityWalk that traverses an entity hierarchy in depth-first order
 */
export class HierarchicalEntityWalk implements EntityWalk {
  private visited: Set<EntityId> = new Set();
  private stack: Entity[] = [];
  private entityLookup: Map<EntityId, Entity>;
  private dirtyFlags?: DirtyFlag;
  
  /**
   * Create a new hierarchical entity walk
   * @param root The root entity to start from
   * @param entityLookup Map of all entities by ID
   * @param dirtyFlags Optional filter for dirty flags
   */
  constructor(
    root: Entity,
    entityLookup: Map<EntityId, Entity>,
    dirtyFlags?: DirtyFlag
  ) {
    this.stack.push(root);
    this.entityLookup = entityLookup;
    this.dirtyFlags = dirtyFlags;
  }
  
  /**
   * Get the next entity in the depth-first traversal
   */
  next(): EntityWalkResult {
    while (this.stack.length > 0) {
      const entity = this.stack.pop()!;
      this.visited.add(entity.id);

      // Push children in reverse so they pop in order; skip branches with nothing matching
      const children = Array.from(entity.children.values());
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        if (!this.visited.has(child.id) && this.descendsInto(child)) {
          this.stack.push(child);
        }
      }

      if (this.matches(entity)) {
        return { entity, done: false };
      }
    }
    return { entity: null, done: true };
  }

  private get unfiltered(): boolean {
    return this.dirtyFlags === undefined || this.dirtyFlags === DirtyFlag.ALWAYS;
  }

  private descendsInto(child: Entity): boolean {
    return this.unfiltered || child.isDirty(this.dirtyFlags!) || child.isChildDirty(this.dirtyFlags!);
  }

  /** `DirtyFlag.NONE` matches nothing, so such a walk ends after the root. */
  private matches(entity: Entity): boolean {
    return this.unfiltered || entity.isDirty(this.dirtyFlags!);
  }
  
  /**
   * Make this walk iterable so it can be used in for...of loops
   */
  [Symbol.iterator](): Iterator<EntityWalkResult> {
    // Return the iterator with next, return, and throw methods
    return {
      next: () => {
        const result = this.next();
        return {
          value: result,
          done: result.done
        };
      },
      return: (value?: unknown) => {
        return { value, done: true };
      },
      throw: (e?: unknown) => {
        throw e;
      }
    };
  }
}

/**
 * Create a hierarchical entity walk starting from a root entity
 * @param root The root entity to start from
 * @param entityLookup Map of all entities by ID
 * @param dirtyFlags Optional filter for dirty flags
 * @returns An EntityWalk for traversing the hierarchy
 */
export function createHierarchicalWalk(
  root: Entity,
  entityLookup: Map<EntityId, Entity>,
  dirtyFlags?: DirtyFlag
): EntityWalk {
  return new HierarchicalEntityWalk(root, entityLookup, dirtyFlags);
} 