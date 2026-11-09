import { Entity } from '../core/Entity';
import { DirtyFlag } from '../core/DirtyFlag';
import { EntityId } from '../utils/EntityId';
import { BaseProjection, EntityWalk } from './Projection';
import { ComponentIndexWalk } from './walks/ComponentIndexWalk';
import { ComponentClass, BaseComponent } from '../core/Component';

/**
 * Projection that indexes entities by component type for fast lookups
 */
export class ComponentIndex extends BaseProjection {
  /** Map of component types to sets of entity IDs */
  private _index: Map<string, Set<EntityId>> = new Map();
  
  /** Map of entity IDs to the component types they have */
  private _entityComponents: Map<EntityId, Set<string>> = new Map();
  
  /**
   * Create a new component index
   */
  constructor() {
    // Component index is interested in all dirty flags since any component can change
    super(DirtyFlag.ALL);
  }

  getEntityWalk(entityLookup: Map<EntityId, Entity>, dirtyFlags?: DirtyFlag): EntityWalk {
    return new ComponentIndexWalk(this._index, this._entityComponents, entityLookup, dirtyFlags);
  }
  
  /**
   * Get all entities that have a specific component type
   * @param componentClass The component class to look for
   * @returns Set of entity IDs with the specified component
   */
  getEntitiesWith<T extends BaseComponent>(componentClass: ComponentClass<T>): ReadonlySet<EntityId> {
    return this._index.get(componentClass.name) || new Set();
  }
  
  /**
   * Get all entities that have all of the specified component types
   * @param componentClasses The component classes to look for
   * @returns Set of entity IDs with all the specified components
   */
  getEntitiesWithAll(...componentClasses: ComponentClass[]): Set<EntityId> {
    const componentTypes = componentClasses.map(c => c.name);
    return this._getEntitiesWithComponentTypes(componentTypes);
  }

  /**
   * @deprecated Use getEntitiesWith(ComponentClass) instead
   */
  getEntitiesWithComponent(componentType: string): ReadonlySet<EntityId> {
    return this._index.get(componentType) || new Set();
  }
  
  /**
   * @deprecated Use getEntitiesWithAll(...ComponentClasses) instead
   */
  getEntitiesWithComponents(componentTypes: string[]): Set<EntityId> {
    return this._getEntitiesWithComponentTypes(componentTypes);
  }

  /**
   * Internal method to get entities with multiple component types by string
   */
  private _getEntitiesWithComponentTypes(componentTypes: string[]): Set<EntityId> {
    if (componentTypes.length === 0) {
      return new Set();
    }
    
    if (componentTypes.length === 1) {
      return new Set(this.getEntitiesWithComponent(componentTypes[0]));
    }
    
    // Sort by smallest set first for better performance
    const sortedTypes = [...componentTypes].sort((a, b) => {
      const aSize = this._index.get(a)?.size || 0;
      const bSize = this._index.get(b)?.size || 0;
      return aSize - bSize;
    });
    
    // Start with the smallest set
    const result = new Set(this._index.get(sortedTypes[0]) || []);
    
    // Intersect with remaining sets
    for (let i = 1; i < sortedTypes.length; i++) {
      const currentSet = this._index.get(sortedTypes[i]);
      if (!currentSet || currentSet.size === 0) {
        return new Set(); // Empty intersection
      }
      
      // Filter the result to only keep entities in both sets
      for (const entityId of result) {
        if (!currentSet.has(entityId)) {
          result.delete(entityId);
        }
      }
      
      if (result.size === 0) {
        break; // Empty result, no need to continue
      }
    }
    
    return result;
  }
  
  /**
   * Update the index with an entity's components
   * @param entity The entity to update
   */
  updateEntity(entity: Entity): void {
    const entityId = entity.id;
    
    // Get the current set of component types for this entity
    const currentTypes = this._entityComponents.get(entityId) || new Set();
    
    // Get the new set of component types
    const newTypes = new Set<string>();
    for (const [type] of entity.components) {
      newTypes.add(type);
    }
    
    // Find types to add and remove
    const typesToAdd = new Set<string>();
    const typesToRemove = new Set<string>();
    
    for (const type of newTypes) {
      if (!currentTypes.has(type)) {
        typesToAdd.add(type);
      }
    }
    
    for (const type of currentTypes) {
      if (!newTypes.has(type)) {
        typesToRemove.add(type);
      }
    }
    
    // Update the index
    for (const type of typesToAdd) {
      if (!this._index.has(type)) {
        this._index.set(type, new Set());
      }
      this._index.get(type)!.add(entityId);
    }
    
    for (const type of typesToRemove) {
      const entities = this._index.get(type);
      if (entities) {
        entities.delete(entityId);
        if (entities.size === 0) {
          this._index.delete(type);
        }
      }
    }
    
    // Store the new set of components for this entity
    if (newTypes.size > 0) {
      this._entityComponents.set(entityId, newTypes);
    } else {
      this._entityComponents.delete(entityId);
    }
  }
  
  /**
   * Remove an entity from the index
   * @param entityId The ID of the entity to remove
   */
  removeEntity(entityId: EntityId): void {
    const types = this._entityComponents.get(entityId);
    if (!types) return;
    
    // Remove from all component type sets
    for (const type of types) {
      const entities = this._index.get(type);
      if (entities) {
        entities.delete(entityId);
        if (entities.size === 0) {
          this._index.delete(type);
        }
      }
    }
    
    // Remove from entity components map
    this._entityComponents.delete(entityId);
  }
  
  /**
   * Clear the entire index
   */
  clear(): void {
    this._index.clear();
    this._entityComponents.clear();
  }
} 