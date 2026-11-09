import { EntityId, generateEntityId } from '../utils/EntityId';
import { BaseComponent, getDirtyFlagForComponent } from './Component';
import { DirtyFlag, isDirty, isChildDirty, markDirty, markChildDirty, clearDirty } from './DirtyFlag';
import { ComponentOwnership } from './Ownership';
import { v4 as uuidv4 } from 'uuid';
import { BaseEvent } from '../utils/EventTypes';
import { ChildAddedEvent, ChildRemovedEvent, SlotDetachEvent } from '../events/graph';
import type { ScopeEntity } from './ScopeEntity';
import { RootScopeRegistry } from './RootScopeRegistry';
import type { RootScopeEntity } from './RootScopeEntity';
import { ScopeBoundaryComponent } from '../components/ScopeBoundary';
import type { EntityType } from './EntityType';

/**
 * Callback type for dispatching events to the World.
 * Set by World to receive event instances when graph relationships change.
 */
export type WorldEventDispatcher = (event: BaseEvent, sourceEntity?: Entity) => void;

/** Scope boundary operations used by Entity without importing ScopeEntity at runtime. */
type ScopeBoundary = {
  id: EntityId;
  addScopedEntity(entity: Entity): void;
  removeScopedEntity(entityId: EntityId): void;
  registerChildScope(scope: ScopeBoundary): void;
  dispatchEvent(event: BaseEvent): void;
  localToWorld(point: { x: number; y: number }): { x: number; y: number };
  worldToLocal(point: { x: number; y: number }): { x: number; y: number };
  handleEntityScopeTransfer(
    entity: Entity,
    oldScope: ScopeBoundary,
    newScope: ScopeBoundary,
  ): void;
};

/**
 * Represents a node in the entity graph
 */
export class Entity {
  /** Unique identifier for this entity */
  protected _id: EntityId;
  
  /** Reference to the parent entity */
  protected _parent: Entity | null = null;
  
  /** Map of child entity IDs to child entities */
  private _children: Map<EntityId, Entity> = new Map();
  
  /** 
   * Set of registered slot IDs on this entity.
   * Slots are named positions where children can be placed (e.g., 'leftHand', 'belt_0').
   * Registered by components like InventoryComponent on attach.
   */
  private _registeredSlots: Set<string> = new Set();
  
  /**
   * Map of slot ID to child entity for slotted children.
   * A slot can be empty (not in this map) or contain exactly one child.
   */
  private _slottedChildren: Map<string, Entity> = new Map();
  
  /**
   * Reverse lookup: child entity ID to slot ID.
   * Used for getSlotForChild() and when removing children from slots.
   */
  private _childToSlot: Map<EntityId, string> = new Map();
  
  /** Map of component types to components */
  private _components: Map<string, BaseComponent> = new Map();
  
  /** Map of component types to ownership overrides */
  private _componentOwnershipOverrides: Map<string, ComponentOwnership> = new Map();
  
  /** Bit flags to track dirty state */
  private _dirtyFlags: number = 0;
  
  /**
   * Prefab identity — the registered EntityType this instance was created from.
   */
  private _prefabType?: EntityType;
  
  /** Set of component types in this entity and its descendants */
  private _containsComponentTypes: Set<string> = new Set();
  
  /** Array of entity types in hierarchy order (base class to most derived) */
  protected _typeHierarchy: string[] = [];

  /** Cached nearest ancestor scope for O(1) scope lookup */
  protected _parentScope: ScopeBoundary | null = null;
  
  /**
   * Static dispatcher for graph change events.
   * Routes events to the nearest scope entity.
   */
  private static _worldEventDispatcher: WorldEventDispatcher | null = null;
  
  /**
   * Set the world event dispatcher. Called by World during initialization.
   * @internal
   */
  static setWorldEventDispatcher(dispatcher: WorldEventDispatcher | null): void {
    Entity._worldEventDispatcher = dispatcher;
  }
  
  /**
   * Dispatch a graph change event to the nearest scope if a dispatcher is registered.
   */
  private _dispatchToWorld(event: BaseEvent): void {
    if (Entity._worldEventDispatcher) {
      Entity._worldEventDispatcher(event, this);
    }
  }

  /**
   * Find the nearest ScopeEntity ancestor for an entity.
   */
  static findNearestScopeEntity(entity: Entity | null): ScopeBoundary | null {
    if (!entity) {
      return RootScopeRegistry.tryGetInstance();
    }

    if (Entity.isScopeEntity(entity) && !entity.parent) {
      return entity as unknown as ScopeBoundary;
    }

    let current: Entity | null = entity.parent;
    while (current) {
      if (Entity.isScopeBoundary(current)) {
        return current as unknown as ScopeBoundary;
      }
      current = current.parent;
    }

    return RootScopeRegistry.tryGetInstance();
  }

  static isScopeEntity(entity: Entity): entity is ScopeEntity {
    return entity.typeHierarchy.includes('scope') || entity.typeHierarchy.includes('rootScope');
  }

  static isScopeBoundary(entity: Entity): boolean {
    return Entity.isScopeEntity(entity) || entity.hasComponent(ScopeBoundaryComponent);
  }

  /**
   * Get the nearest scope that owns this entity for simulation/rendering.
   */
  getNearestScope(): ScopeBoundary {
    if (this._parentScope) {
      return this._parentScope;
    }
    const scope = Entity.findNearestScopeEntity(this);
    if (!scope) {
      throw new Error('No root scope initialized');
    }
    this._parentScope = scope;
    return scope;
  }

  /** @internal Update cached scope pointer after reparenting or scope transfer. */
  setParentScope(scope: ScopeBoundary | null): void {
    this._parentScope = scope;
  }

  /**
   * O(1) access to the root scope instance.
   */
  getRootScope(): RootScopeEntity {
    return RootScopeRegistry.getInstance();
  }

  /**
   * Nearest ScopeEntity or root that owns projection/scoping for this entity.
   * Plain entities with ScopeBoundaryComponent are render boundaries only — scoping
   * falls through to the nearest ScopeEntity ancestor or root.
   */
  static resolveScopeOwner(entity: Entity): RootScopeEntity | ScopeEntity | null {
    let current: Entity | null = entity;
    while (current) {
      if (Entity.isScopeEntity(current)) {
        return current as unknown as ScopeEntity;
      }
      current = current.parent;
    }
    return RootScopeRegistry.tryGetInstance();
  }

  /**
   * Recompute cached scope pointers for this entity and all descendants.
   */
  static updateScopeCacheForSubtree(entity: Entity): void {
    const visit = (current: Entity): void => {
      const scopeOwner = Entity.resolveScopeOwner(current);
      if (!scopeOwner) {
        return;
      }

      current.setParentScope(scopeOwner as unknown as ScopeBoundary);
      scopeOwner.addScopedEntity(current);

      if (Entity.isScopeEntity(current) && current.parent) {
        const parentScope = Entity.findNearestScopeEntity(current.parent);
        if (parentScope && parentScope.id !== current.id) {
          parentScope.registerChildScope(current as unknown as ScopeBoundary);
        }
      }

      for (const child of current.children.values()) {
        visit(child);
      }
    };

    visit(entity);
  }
  
  /**
   * Create a new entity
   * @param id Optional custom ID (generates UUID if not provided)
   * @param parent Optional parent entity
   * @param typeHierarchy Optional type hierarchy for derived classes
   * @param key Optional logical key for named lookups
   */
  constructor(id?: EntityId, parent?: Entity, typeHierarchy: string[] = ['entity']) {
    this._id = id || generateEntityId();
    this._typeHierarchy = typeHierarchy;
    
    if (parent) {
      this.setParent(parent);
    }
  }
  
  /**
   * Get the unique identifier for this entity
   */
  // eslint-disable-next-line no-restricted-syntax
  get id(): EntityId {
    return this._id;
  }
  
  /**
   * Get the parent entity
   */
  // eslint-disable-next-line no-restricted-syntax
  get parent(): Entity | null {
    return this._parent;
  }
  
  /**
   * Get all child entities (includes both slotted and unslotted children)
   */
  // eslint-disable-next-line no-restricted-syntax
  get children(): ReadonlyMap<EntityId, Entity> {
    return this._children;
  }
  
  /**
   * Get all components
   */
  // eslint-disable-next-line no-restricted-syntax
  get components(): ReadonlyMap<string, BaseComponent> {
    return this._components;
  }
  
  /**
   * Get the dirty flags
   */
  // eslint-disable-next-line no-restricted-syntax
  get dirtyFlags(): number {
    return this._dirtyFlags;
  }
  
  /**
   * Get the type hierarchy array (from base class to most derived)
   */
  // eslint-disable-next-line no-restricted-syntax
  get typeHierarchy(): readonly string[] {
    return this._typeHierarchy;
  }
  
  /**
   * Check if the entity is of a specific type (including inheritance)
   * @param type The type to check
   * @returns True if the entity is of the specified type
   */
  isOfType(type: string): boolean {
    return this._typeHierarchy.includes(type);
  }

  /**
   * Check if this entity was instantiated from a specific prefab.
   */
  isPrefab(prefabType: EntityType): boolean {
    return this._prefabType === prefabType;
  }

  /**
   * Get the most specific class in the entity hierarchy (scope, entity, etc.).
   */
  // eslint-disable-next-line no-restricted-syntax
  get derivedType(): string {
    return this._typeHierarchy[this._typeHierarchy.length - 1];
  }

  /**
   * Prefab this entity was created from, if any.
   */
  get prefabType(): EntityType | undefined {
    return this._prefabType;
  }

  /**
   * Set prefab identity. Called by EntityFactory and create-entity operations.
   */
  setPrefabType(prefabType: EntityType): void {
    this._prefabType = prefabType;
  }
  
  /**
   * Internal method to set parent without emitting events.
   * Used by slot methods that handle their own event emission.
   * @internal
   */
  _setParentInternal(parent: Entity | null): this {
    const oldParent = this._parent;
    
    // Remove from current parent if exists
    if (oldParent) {
      oldParent._children.delete(this.id);

      // Update parent's containsComponentTypes
      this._propagateComponentTypesOnRemoval(oldParent);
    }
    
    // Set new parent
    this._parent = parent;
    
    // Add to new parent's children if exists
    if (parent) {
      parent._children.set(this.id, this);
    
      // Update new parent's containsComponentTypes
      for (const type of this._containsComponentTypes) {
        parent._updateContainsComponentType(type, true);
      }
    }
    
    return this;
  }
  
  /**
   * Set the parent entity.
   * For unslotted children, emits ChildRemovedEvent and ChildAddedEvent.
   * For slotted children, use setChildInSlot() which handles events appropriately.
   * 
   * @param parent The new parent entity or null to remove from parent
   * @returns This entity for chaining
   */
  setParent(parent: Entity | null): this {
    const oldParent = this._parent;
    const oldScope = this._parentScope ?? Entity.findNearestScopeEntity(this);
    const wasSlotted = oldParent ? oldParent._childToSlot.has(this.id) : false;
    const oldSlotId = wasSlotted ? oldParent!._childToSlot.get(this.id)! : null;
    
    // If this child was in a slot, clean up slot tracking
    if (wasSlotted && oldSlotId) {
      oldParent!._slottedChildren.delete(oldSlotId);
      oldParent!._childToSlot.delete(this.id);
    }
    
    // Do the actual parent change
    this._setParentInternal(parent);
    
    // Emit events for the relationship change
    if (oldParent) {
      this._dispatchToWorld(new ChildRemovedEvent(oldParent, this, oldSlotId));
    }
    if (parent) {
      // If being added via setParent (not via setChildInSlot), it's unslotted
      this._dispatchToWorld(new ChildAddedEvent(parent, this, null));
    }

    Entity.updateScopeCacheForSubtree(this);

    const newScope = this.getNearestScope();
    if (
      oldScope &&
      newScope &&
      oldScope.id !== newScope.id &&
      Entity.isScopeEntity(oldScope as unknown as Entity) &&
      Entity.isScopeEntity(newScope as unknown as Entity)
    ) {
      (newScope as ScopeBoundary).handleEntityScopeTransfer(this, oldScope, newScope);
    }
    
    return this;
  }
  
  /**
   * Add a child entity
   * @param child The child entity to add
   * @returns This entity for chaining
   */
  addChild(child: Entity): this {
    child.setParent(this);
    return this;
  }
  
  /**
   * Remove a child entity
   * @param childId The ID of the child entity to remove
   * @returns The removed child entity or undefined if not found
   */
  removeChild(childId: EntityId): Entity | undefined {
    const child = this._children.get(childId);
    if (child) {
      child.setParent(null);
    }
    return child;
  }
  
  // ============================================
  // Named Slot Management
  // ============================================
  
  /**
   * Register a named slot on this entity.
   * Slots are named positions where children can be placed (e.g., 'leftHand', 'belt_0').
   * Typically called by components like InventoryComponent in their onAttach lifecycle.
   * 
   * @param slotId The unique identifier for this slot
   * @throws Error if a slot with this ID is already registered
   */
  registerSlot(slotId: string): void {
    if (this._registeredSlots.has(slotId)) {
      throw new Error(`Slot '${slotId}' is already registered on entity ${this._id}`);
    }
    this._registeredSlots.add(slotId);
  }
  
  /**
   * Unregister a named slot from this entity.
   * If the slot contains a child, the child will be removed from the slot.
   * Note: Graph change events (SlotDetachEvent) will be emitted if the slot is occupied.
   * 
   * @param slotId The identifier of the slot to unregister
   * @returns The child that was in the slot (if any), or null
   */
  unregisterSlot(slotId: string): Entity | null {
    if (!this._registeredSlots.has(slotId)) {
      // Gracefully handle unregistering non-existent slot
      return null;
    }
    
    // If slot is occupied, remove the child first
    const child = this._slottedChildren.get(slotId);
    if (child) {
      // Emit SlotDetachEvent BEFORE removing (so listeners know the state)
      this._dispatchToWorld(new SlotDetachEvent(this, child, slotId));
      
      // Remove from slot tracking
      this._slottedChildren.delete(slotId);
      this._childToSlot.delete(child.id);
      
      // Remove parent relationship
      child._setParentInternal(null);
      
      // Emit ChildRemovedEvent after the relationship is severed
      this._dispatchToWorld(new ChildRemovedEvent(this, child, slotId));
    }
    
    this._registeredSlots.delete(slotId);
    return child ?? null;
  }
  
  /**
   * Check if a slot is registered on this entity.
   * @param slotId The slot identifier to check
   */
  hasSlot(slotId: string): boolean {
    return this._registeredSlots.has(slotId);
  }
  
  /**
   * Get all registered slot IDs for this entity.
   * @returns Array of slot identifiers
   */
  getRegisteredSlots(): string[] {
    return Array.from(this._registeredSlots);
  }
  
  /**
   * Place a child entity into a named slot, or clear the slot.
   * 
   * - If child is provided: sets the child in the slot (removes any existing child first)
   * - If child is null: clears the slot
   * 
   * Emits ChildRemovedEvent when removing occupant, ChildAddedEvent when placing.
   * 
   * @param slotId The slot to place the child in
   * @param child The child entity to place, or null to clear the slot
   * @throws Error if the slot is not registered
   */
  setChildInSlot(slotId: string, child: Entity | null): void {
    if (!this._registeredSlots.has(slotId)) {
      throw new Error(`Slot '${slotId}' is not registered on entity ${this._id}`);
    }
    
    // Get current occupant
    const currentChild = this._slottedChildren.get(slotId);
    
    // If setting same child, nothing to do
    if (currentChild === child) {
      return;
    }
    
    // Remove current occupant if any
    if (currentChild) {
      const oldScope = currentChild._parentScope ?? Entity.findNearestScopeEntity(currentChild);
      this._slottedChildren.delete(slotId);
      this._childToSlot.delete(currentChild.id);
      currentChild._setParentInternal(null);
      this._dispatchToWorld(new ChildRemovedEvent(this, currentChild, slotId));
      Entity.updateScopeCacheForSubtree(currentChild);
      const newScope = Entity.findNearestScopeEntity(currentChild);
      if (
        oldScope &&
        newScope &&
        oldScope.id !== newScope.id &&
        Entity.isScopeEntity(oldScope as unknown as Entity) &&
        Entity.isScopeEntity(newScope as unknown as Entity)
      ) {
        (newScope as ScopeBoundary).handleEntityScopeTransfer(currentChild, oldScope, newScope);
      }
    }
    
    // Place new child if provided
    if (child) {
      const oldScope = child._parentScope ?? Entity.findNearestScopeEntity(child);
      // If child has an existing parent, handle that relationship
      const oldParent = child._parent;
      const wasSlotted = oldParent ? oldParent._childToSlot.has(child.id) : false;
      const oldSlotId = wasSlotted ? oldParent!._childToSlot.get(child.id)! : null;
      
      // Clean up old slot tracking if was in a slot
      if (wasSlotted && oldSlotId && oldParent) {
        oldParent._slottedChildren.delete(oldSlotId);
        oldParent._childToSlot.delete(child.id);
      }
      
      // If moving from another parent, emit ChildRemovedEvent for old parent
      if (oldParent && oldParent !== this) {
        child._setParentInternal(null); // Disconnect from old parent first
        this._dispatchToWorld(new ChildRemovedEvent(oldParent, child, oldSlotId));
      }
      
      // Set new parent relationship
      child._setParentInternal(this);
      
      // Track in slot maps
      this._slottedChildren.set(slotId, child);
      this._childToSlot.set(child.id, slotId);
      
      // Emit ChildAddedEvent with the slot ID
      this._dispatchToWorld(new ChildAddedEvent(this, child, slotId));

      Entity.updateScopeCacheForSubtree(child);
      const newScope = Entity.findNearestScopeEntity(child);
      if (
        oldScope &&
        newScope &&
        oldScope.id !== newScope.id &&
        Entity.isScopeEntity(oldScope as unknown as Entity) &&
        Entity.isScopeEntity(newScope as unknown as Entity)
      ) {
        (newScope as ScopeBoundary).handleEntityScopeTransfer(child, oldScope, newScope);
      }
    }
  }
  
  /**
   * Get the child entity in a specific slot.
   * @param slotId The slot to query
   * @returns The child entity in the slot, or null if empty or slot doesn't exist
   */
  getChildInSlot(slotId: string): Entity | null {
    return this._slottedChildren.get(slotId) ?? null;
  }
  
  /**
   * Get the slot ID that a child entity occupies (reverse lookup).
   * @param child The child entity to find
   * @returns The slot ID, or null if the child is not in a slot on this entity
   */
  getSlotForChild(child: Entity): string | null {
    return this._childToSlot.get(child.id) ?? null;
  }
  
  /**
   * Check if a specific slot is currently occupied.
   * @param slotId The slot to check
   * @returns True if the slot exists and contains a child
   */
  isSlotOccupied(slotId: string): boolean {
    return this._slottedChildren.has(slotId);
  }
  
  /**
   * Get all occupied slots as a map of slotId -> child entity.
   * Useful for UI rendering to show all inventory slots at once.
   * @returns Map of slot IDs to their occupant entities
   */
  getSlotMap(): ReadonlyMap<string, Entity> {
    return this._slottedChildren;
  }
  
  /**
   * Add a component to this entity
   * @param component The component to add
   * @returns This entity for chaining
   */
  addComponent(component: BaseComponent): this {
    const type = component.type;
    
    // Add component
    this._components.set(type, component);
    
    // Update containsComponentTypes for this entity and ancestors
    this._updateContainsComponentType(type, true);
    
    // Mark appropriate dirty flag based on component's static dirtyFlag property
    const dirtyFlag = getDirtyFlagForComponent(component);
    this.markDirty(dirtyFlag);
    
    return this;
  }

  /**
   * Replace a component on this entity
   * @param component The new component to replace the existing one
   * @returns This entity for chaining
   */
  replaceComponent(component: BaseComponent): this {
    const oldType = component.type;
    
    // Remove old component
    this._components.delete(oldType);
    this._updateContainsComponentType(oldType, false);

    // Add new component
    this._components.set(component.type, component);
    this._updateContainsComponentType(component.type, true);

    // Mark appropriate dirty flag based on component's static dirtyFlag property
    const dirtyFlag = getDirtyFlagForComponent(component);
    this.markDirty(dirtyFlag);

    return this;
  }
  
  /**
   * Get a component by its class.
   * The component type is derived from the class name.
   * 
   * Supports polymorphic lookup: if searching for `ClientRefComponent` and
   * the entity has a `PlayerComponent extends ClientRefComponent`, it will
   * be found and returned.
   * 
   * @param componentClass The component class to retrieve
   * @returns The component or undefined if not found
   * 
   * @example
   * ```typescript
   * const position = entity.getComponent(PositionComponent);
   * if (position) {
   *   console.log(position.x, position.y);
   * }
   * ```
   */
  getComponent<T extends BaseComponent>(componentClass: { name: string; prototype: T }): T | undefined {
    const typeName = componentClass.name;
    
    // Fast path: direct match by type name
    const direct = this._components.get(typeName);
    if (direct) {
      return direct as T;
    }
    
    // Slow path: check if any component's type hierarchy includes this type
    // This enables polymorphic lookup (e.g., find PlayerComponent when searching for ClientRefComponent)
    for (const component of this._components.values()) {
      if (component.typeHierarchy?.includes(typeName)) {
        return component as T;
      }
    }
    
    return undefined;
  }

  /**
   * Get all components that are instances of the specified class.
   * Uses type hierarchy for polymorphic lookup.
   * 
   * @param componentClass The component class to search for
   * @returns Array of matching components
   * 
   * @example
   * ```typescript
   * // Get all SpriteLayerComponent subclasses (BodyLayer, HeadLayer, etc.)
   * const layers = entity.getComponentsOfType(SpriteLayerComponent);
   * ```
   */
  getComponentsOfType<T extends BaseComponent>(
    componentClass: { name: string; prototype: T }
  ): T[] {
    const typeName = componentClass.name;
    const matches: T[] = [];
    
    for (const component of this._components.values()) {
      // Check if this component's hierarchy includes the target type
      if (component.type === typeName || component.typeHierarchy?.includes(typeName)) {
        matches.push(component as T);
      }
    }
    
    return matches;
  }

  /**
   * Internal method to get a component by its type name string.
   * Used by OperationExecutor for network mutator operations where
   * the component type comes from serialized data.
   * 
   * @internal
   * @param typeName The component type name (e.g., 'VelocityComponent')
   * @returns The component instance or undefined
   */
  _getComponentByType(typeName: string): BaseComponent | undefined {
    return this._components.get(typeName);
  }
  
  /**
   * Remove a component by its class.
   * The component type is derived from the class name.
   * 
   * @param componentClass The component class to remove
   * @returns True if the component was removed, false if not found
   */
  removeComponent<T extends BaseComponent>(componentClass: { name: string; prototype: T }): boolean {
    const type = componentClass.name;
    const component = this._components.get(type) as T | undefined;
    if (component) {
      // Get dirty flag before removing (from the component's static property)
      const dirtyFlag = getDirtyFlagForComponent(component);
      
      this._components.delete(type);
      
      // Update containsComponentTypes
      this._updateContainsComponentType(type, false);
      
      // Mark dirty
      this.markDirty(dirtyFlag);
      
      return true;
    }
    return false;
  }
  
  /**
   * Check if the entity has a component of the specified class.
   * 
   * Supports polymorphic lookup: if checking for `ClientRefComponent` and
   * the entity has a `PlayerComponent extends ClientRefComponent`, it will
   * return true.
   * 
   * @param componentClass The component class to check for
   * @returns True if the entity has the component
   */
  hasComponent<T extends BaseComponent>(componentClass: { name: string; prototype: T }): boolean {
    const typeName = componentClass.name;
    
    // Fast path: direct match
    if (this._components.has(typeName)) {
      return true;
    }
    
    // Slow path: check type hierarchies
    for (const component of this._components.values()) {
      if (component.typeHierarchy?.includes(typeName)) {
        return true;
      }
    }
    
    return false;
  }
  
  /**
   * Set an ownership override for a specific component type on this entity.
   * This allows instance-level ownership configuration that differs from the class default.
   * 
   * @param componentClass The component class to set ownership for
   * @param ownership The ownership configuration
   * @returns This entity for chaining
   * 
   * @example
   * ```typescript
   * // Make this specific entity's position server-authoritative
   * entity.setComponentOwnership(PositionComponent, OwnershipPresets.SERVER_AUTHORITATIVE);
   * ```
   */
  setComponentOwnership(
    componentClass: { name: string },
    ownership: ComponentOwnership
  ): this {
    this._componentOwnershipOverrides.set(componentClass.name, ownership);
    return this;
  }
  
  /**
   * Get the ownership override for a specific component type, if any.
   * Returns undefined if no override is set (use class default).
   * 
   * @param componentType The component type name to check
   * @returns The ownership override, or undefined if not set
   */
  getComponentOwnershipOverride(componentType: string): ComponentOwnership | undefined {
    return this._componentOwnershipOverrides.get(componentType);
  }
  
  /**
   * Clear the ownership override for a specific component type.
   * The component will revert to its class-level default ownership.
   * 
   * @param componentClass The component class to clear ownership for
   * @returns True if an override was cleared, false if none existed
   */
  clearComponentOwnership(componentClass: { name: string }): boolean {
    return this._componentOwnershipOverrides.delete(componentClass.name);
  }
  
  /**
   * Check if this entity or any of its descendants have a component of the specified type
   * @param type The component type to check for
   * @returns True if the entity or any descendant has the component
   */
  containsComponentType(type: string): boolean {
    return this._containsComponentTypes.has(type);
  }
  
  /**
   * Check if this entity is dirty for a specific flag
   * @param flag The flag to check
   * @returns True if the entity is dirty for the specified flag
   */
  isDirty(flag: DirtyFlag): boolean {
    return isDirty(this._dirtyFlags, flag);
  }
  
  /**
   * Check if any child has a specific dirty flag
   * @param flag The flag to check children for
   * @returns True if any child has the specified dirty flag
   */
  isChildDirty(flag: DirtyFlag): boolean {
    return isChildDirty(this._dirtyFlags, flag);
  }
  
  /**
   * Mark this entity as dirty with the specified flag
   * @param flag The dirty flag to set
   * @returns This entity for chaining
   */
  markDirty(flag: DirtyFlag): this {
    this._dirtyFlags = markDirty(this._dirtyFlags, flag);
    
    // Propagate to parent
    if (this._parent) {
      this._parent.markChildDirty(flag);
    }
    
    return this;
  }
  
  /**
   * Mark children as having the specified dirty flag
   * @param flag The dirty flag to set for children
   * @returns This entity for chaining
   */
  markChildDirty(flag: DirtyFlag): this {
    this._dirtyFlags = markChildDirty(this._dirtyFlags, flag);
    
    // Propagate to parent
    if (this._parent) {
      this._parent.markChildDirty(flag);
    }
    
    return this;
  }
  
  /**
   * Clear the specified dirty flags
   * @param mask The flags to clear (can be a combination of flags)
   * @returns This entity for chaining
   */
  clearDirty(mask: DirtyFlag): this {
    this._dirtyFlags = clearDirty(this._dirtyFlags, mask);
    return this;
  }
  
  
  /**
   * Destroy this entity and all its children
   */
  destroy(): void {
    // Remove all children
    for (const childId of [...this._children.keys()]) {
      const child = this._children.get(childId);
      if (child) {
        child.destroy();
      }
    }
    
    // Remove from parent
    if (this._parent) {
      this._parent._children.delete(this.id);
    }
    
    // Clear references
    this._parent = null;
    this._children.clear();
    this._components.clear();
    this._containsComponentTypes.clear();
    this._registeredSlots.clear();
    this._slottedChildren.clear();
    this._childToSlot.clear();
  }
  
  /**
   * Update the containsComponentTypes set for this entity and its ancestors
   * @param type The component type to update
   * @param add Whether to add or remove the type
   */
  private _updateContainsComponentType(type: string, add: boolean): void {
    if (add) {
      this._containsComponentTypes.add(type);
      if (this._parent) {
        this._parent._updateContainsComponentType(type, add);
      }
    } else {
      // Only remove if no children have this component
      let anyChildHasIt = false;
      for (const child of this._children.values()) {
        if (child.containsComponentType(type)) {
          anyChildHasIt = true;
          break;
        }
      }
      
      if (!anyChildHasIt && !this._components.has(type)) {
        this._containsComponentTypes.delete(type);
        
        // Propagate to parent
        if (this._parent) {
          this._parent._updateContainsComponentType(type, false);
        }
      }
    }
  }
  
  /**
   * Recalculate containsComponentTypes for a parent when a child is removed
   * @param parent The parent to update
   */
  private _propagateComponentTypesOnRemoval(parent: Entity): void {
    // For each contained component type, check if parent should still contain it
    for (const type of this._containsComponentTypes) {
      parent._updateContainsComponentType(type, false);
    }
  }
  
  
  /**
   * Builder for creating entities in a fluent API style.
   * Use `Entity.Builder.create()` to instantiate.
   */
  static Builder = class EntityBuilder {
    public _entity: Entity;
    public _entityId?: string;
    public _components: Record<string, BaseComponent> = {};
    public _dirtyFlags: DirtyFlag = DirtyFlag.NONE;
    public _childBuilders: ((parent: Entity) => Entity)[] = [];
    public _typeHierarchy: string[] = ['entity'];
    
    /** @internal Use `Entity.Builder.create()` instead */
    constructor(id?: string) {
      this._entity = new Entity(id || uuidv4(), undefined, this._typeHierarchy);
    }
    
    /**
     * Create a new EntityBuilder instance
     * @param id Optional custom ID for the entity
     */
    static create(id?: string): EntityBuilder {
      return new this(id);
    }
    
    /**
     * Set the entity's type hierarchy (from base to derived)
     */
    withTypeHierarchy(types: string[]): this {
      this._typeHierarchy = types;
      // Update the entity with the new type hierarchy
      this._entity = new Entity(this._entity.id, undefined, this._typeHierarchy);
      return this;
    }
    
    /**
     * Add a type to the entity's type hierarchy
     */
    withType(type: string): this {
      this._typeHierarchy.push(type);
      // Update the entity with the new type hierarchy
      this._entity = new Entity(this._entity.id, undefined, this._typeHierarchy);
      return this;
    }
    
    /**
     * Add a component to the entity
     */
    withComponent<T extends BaseComponent>(component: T): this {
      this._components[component.type] = component;
      return this;
    }
    
    /**
     * Add a child entity to this entity
     */
    withChild(configFn: (builder: EntityBuilder) => void): this {
      const childBuilder = Entity.Builder.create();
      configFn(childBuilder);
      
      this._childBuilders.push((parent) => {
        const child = childBuilder.buildWithParent(parent);
        return child;
      });
      
      return this;
    }
    
    /**
     * Mark the entity with a dirty flag
     */
    markDirty(flag: DirtyFlag): this {
      this._dirtyFlags |= flag;
      return this;
    }
    
    /**
     * Set the entity ID
     * @param id The ID to assign to the entity
     */
    withId(id: string): this {
      this._entityId = id;
      // Update entity key
      if (this._entity) {
        this._entity._id = id;
      }
      return this;
    }
    
    /**
     * Build the entity with a specified parent
     */
    buildWithParent(parent: Entity): Entity {
      // Set the entity key if it was stored
      if (this._entityId && !this._entity._id) {
        this._entity._id = this._entityId;
      }
      
      this._entity.setParent(parent);
      
      // Add all components
      Object.values(this._components).forEach(component => {
        this._entity.addComponent(component);
      });
      
      // Set dirty flags
      if (this._dirtyFlags !== DirtyFlag.NONE) {
        this._entity.markDirty(this._dirtyFlags);
      }

      if (this._dirtyFlags !== DirtyFlag.NONE && this._entity.parent) {
        this._entity.parent.markChildDirty(this._dirtyFlags);
      }
      
      // Add all children
      this._childBuilders.forEach(buildFn => {
        buildFn(this._entity);
      });
      
      return this._entity;
    }
    
    /**
     * Build the entity without a parent
     */
    build(): Entity {
      // Add all components
      Object.values(this._components).forEach(component => {
        this._entity.addComponent(component);
      });
      
      // Set dirty flags
      if (this._dirtyFlags !== DirtyFlag.NONE) {
        this._entity.markDirty(this._dirtyFlags);
      }
      
      // Add all children
      this._childBuilders.forEach(buildFn => {
        buildFn(this._entity);
      });
      
      return this._entity;
    }

  }
}

// TypeScript alias for the nested builder class
export type EntityBuilder = InstanceType<typeof Entity.Builder>; 