import { Entity } from '../core/Entity';
import { DirtyFlag } from '../core/DirtyFlag';
import { EntityId } from '../utils/EntityId';
import { BaseProjection, EntityWalk } from './Projection';
import { BaseComponent } from '../core/Component';

/**
 * Projection for efficiently querying contained entities using the named slot API.
 * 
 * Unlike other projections that maintain indexes, this projection provides
 * query methods that directly use the Entity's slot API. It's optimized
 * for reading container contents without additional data structures.
 * 
 * @example
 * ```typescript
 * // Get slot map for UI rendering
 * const slotMap = containerProjection.getSlotMap(playerId);
 * for (const [slotId, entity] of slotMap) {
 *   console.log(`${slotId}: ${entity?.id ?? 'empty'}`);
 * }
 * 
 * // Get specific slot contents
 * const leftHandItem = containerProjection.getEntityInSlot(playerId, 'leftHand');
 * ```
 */
export class ContainerWalkProjection extends BaseProjection {
  private _entityLookup: Map<EntityId, Entity> = new Map();
  
  /**
   * Optional component class to filter containable entities.
   * If provided, only children with this component are considered "contained".
   */
  private _containableComponent?: { name: string; prototype: BaseComponent };
  
  constructor(containableComponent?: { name: string; prototype: BaseComponent }) {
    // Interested in CONTENTS changes (inventory/containable changes)
    super(DirtyFlag.CONTENTS);
    this._containableComponent = containableComponent;
  }
  
  /**
   * Store entity reference for lookups.
   */
  updateEntity(entity: Entity): void {
    this._entityLookup.set(entity.id, entity);
  }
  
  /**
   * Remove entity reference.
   */
  removeEntity(entityId: EntityId): void {
    this._entityLookup.delete(entityId);
  }
  
  /**
   * Clear all entity references.
   */
  clear(): void {
    this._entityLookup.clear();
  }
  
  /**
   * Get entity walk - not typically used for this projection.
   * Container queries are done via the specific query methods below.
   */
  getEntityWalk(
    entityLookup: Map<EntityId, Entity>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _dirtyFlags?: DirtyFlag
  ): EntityWalk {
    // Update our lookup
    this._entityLookup = entityLookup;
    
    // Return an empty walk - use query methods instead
    return {
      next: () => ({ entity: null, done: true }),
      [Symbol.iterator]: function* () {
        // Empty generator
      }
    };
  }
  
  // ============================================
  // Container Query Methods
  // ============================================
  
  /**
   * Get all containable entities within a container.
   * Returns direct children that have the containable component (if specified)
   * or all slotted children if no component filter.
   * 
   * @param containerId The container entity ID
   * @returns Array of contained entities
   */
  getContainedEntities(containerId: EntityId): Entity[] {
    const container = this._entityLookup.get(containerId);
    if (!container) return [];
    
    const contained: Entity[] = [];
    
    // Get all slotted children
    const slotMap = container.getSlotMap();
    for (const child of slotMap.values()) {
      if (this._containableComponent) {
        if (child.hasComponent(this._containableComponent)) {
          contained.push(child);
        }
      } else {
        contained.push(child);
      }
    }
    
    return contained;
  }
  
  /**
   * Get entity in a specific slot.
   * Uses the graph's named slot API directly.
   * 
   * @param containerId The container entity ID
   * @param slotId The slot identifier
   * @returns The entity in the slot, or null if empty/not found
   */
  getEntityInSlot(containerId: EntityId, slotId: string): Entity | null {
    const container = this._entityLookup.get(containerId);
    return container?.getChildInSlot(slotId) ?? null;
  }
  
  /**
   * Get map of slot → entity for quick UI rendering.
   * Includes both occupied and empty slots.
   * 
   * @param containerId The container entity ID
   * @returns Map of slot IDs to their occupant entities (null for empty)
   */
  getSlotMap(containerId: EntityId): Map<string, Entity | null> {
    const container = this._entityLookup.get(containerId);
    if (!container) return new Map();
    
    const map = new Map<string, Entity | null>();
    for (const slotId of container.getRegisteredSlots()) {
      map.set(slotId, container.getChildInSlot(slotId));
    }
    return map;
  }
  
  /**
   * Get all registered slots for a container.
   * 
   * @param containerId The container entity ID
   * @returns Array of slot identifiers
   */
  getSlotIds(containerId: EntityId): string[] {
    const container = this._entityLookup.get(containerId);
    return container?.getRegisteredSlots() ?? [];
  }
  
  /**
   * Check if a slot exists and is empty.
   * 
   * @param containerId The container entity ID
   * @param slotId The slot identifier
   * @returns True if slot exists and is empty
   */
  isSlotEmpty(containerId: EntityId, slotId: string): boolean {
    const container = this._entityLookup.get(containerId);
    if (!container) return false;
    return container.hasSlot(slotId) && !container.isSlotOccupied(slotId);
  }
  
  /**
   * Find the first empty slot in a container.
   * Useful for auto-placing items.
   * 
   * @param containerId The container entity ID
   * @param slotPrefix Optional prefix to filter slots (e.g., 'belt_')
   * @returns The first empty slot ID, or null if all occupied
   */
  findEmptySlot(containerId: EntityId, slotPrefix?: string): string | null {
    const container = this._entityLookup.get(containerId);
    if (!container) return null;
    
    for (const slotId of container.getRegisteredSlots()) {
      if (slotPrefix && !slotId.startsWith(slotPrefix)) continue;
      if (!container.isSlotOccupied(slotId)) {
        return slotId;
      }
    }
    return null;
  }
  
  /**
   * Get which slot a child entity occupies in a container.
   * 
   * @param containerId The container entity ID
   * @param childId The child entity ID
   * @returns The slot ID, or null if not found
   */
  getSlotForEntity(containerId: EntityId, childId: EntityId): string | null {
    const container = this._entityLookup.get(containerId);
    const child = this._entityLookup.get(childId);
    if (!container || !child) return null;
    return container.getSlotForChild(child);
  }
}

