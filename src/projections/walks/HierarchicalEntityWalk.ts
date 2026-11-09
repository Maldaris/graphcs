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
    // If stack is empty, we're done
    if (this.stack.length === 0) {
      return { entity: null, done: true };
    }
    
    // Get the next entity from the stack
    const entity = this.stack.pop()!;
    this.visited.add(entity.id);
    
    // Push children onto the stack (in reverse order to maintain correct traversal)
    const children = Array.from(entity.children.values());
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      
      // Skip already visited entities
      if (!this.visited.has(child.id)) {
        // If using dirty flags, skip traversing branches that don't match
        if (this.dirtyFlags) {
          if (this.dirtyFlags === DirtyFlag.ALWAYS || 
              child.isDirty(this.dirtyFlags) || 
              child.isChildDirty(this.dirtyFlags)) {
            this.stack.push(child);
          }
        } else {
          this.stack.push(child);
        }
      }
    }
    
    // If we're using dirty flags and this entity doesn't match, skip it
    if (this.dirtyFlags !== undefined && 
        this.dirtyFlags !== DirtyFlag.ALWAYS && 
        !entity.isDirty(this.dirtyFlags)) {
      return this.next(); // Skip this entity and get the next one
    }
    
    return {
      entity: entity,
      done: false
    };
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