import { World } from './World';
import { Entity } from './Entity';
import { DirtyFlag } from './DirtyFlag';
import { ISystem, SystemSide, getSystemSide } from './System';
import { 
  SerializedComponent, 
  SerializationRegistry, 
  autoDeserializeComponent 
} from '../serialization';
import type { IRenderBackend, IRenderer, CameraTransform } from '../render/interfaces';
import { asScopeRenderHost } from '../render/scope/IScopeRenderHost';
import { ScopeRenderTreeSync } from '../render/scope/ScopeRenderTreeSync';
import { RenderCommandBuffer } from '../render/commands';
import { BaseEvent, EventClass } from '../utils/EventTypes';
import { getDirtyFlagForComponent } from './Component';
import { EntityId } from '../utils/EntityId';
import type { CameraViewportConfig, ResyncCallback } from '../network/visibility/types';
import { UIComponentChangedEvent, type ComponentClass } from '../events/ui';

/**
 * Serialized entity with its components
 */
export type SerializedEntity = {
  id: string;
  parentId: string | null;
  /** Slot ID if this entity is in a parent's named slot */
  slotId?: string | null;
  components: Record<string, SerializedComponent>;
  /** Registered slot IDs for this entity (for containers) */
  registeredSlots?: string[];
};

/**
 * Network operation types for state replication
 */
export type NetworkOperation =
  | { op: 'set_component'; entityId: string; component: SerializedComponent; serverTick: number }
  | { op: 'remove_component'; entityId: string; componentType: string; serverTick: number }
  | { op: 'create_entity'; entityId: string; parentId: string | null; slotId?: string | null; components: SerializedComponent[]; registeredSlots?: string[]; serverTick: number }
  | { op: 'delete_entity'; entityId: string; serverTick: number }
  | { op: 'move_entity'; entityId: string; newParentId: string | null; slotId?: string | null; serverTick: number };

/**
 * Configuration for ReplicatedWorld
 */
export type ReplicatedWorldConfig = {
  /** 
   * Enable local system execution for client-side prediction.
   * When false, systems are not executed and the world is purely replicated.
   * Default: false
   */
  enableSystems?: boolean;
};

/**
 * A World variant for client-side state replication.
 * 
 * ReplicatedWorld receives operations from the server and applies them to maintain
 * a synchronized copy of the game state. It extends World to reuse entity management,
 * projections, and component indexing.
 * 
 * Features:
 * - Apply initial world state (full entity graph)
 * - Apply operation batches (delta updates)
 * - Optional system execution for client-side prediction
 * 
 * @example
 * ```typescript
 * const world = new ReplicatedWorld({ enableSystems: false });
 * 
 * // On initial connection
 * client.on(WorldStateEvent, (e) => {
 *   world.applyWorldState(e.entities);
 * });
 * 
 * // On delta updates
 * client.on(OperationBatchEvent, (e) => {
 *   world.applyOperations(e.operations);
 * });
 * ```
 */
export class ReplicatedWorld extends World {
  private systemsEnabled: boolean;
  private serverTick = 0;

  /**
   * Optional render backend for CLIENT-side rendering.
   * When set, renderers run and produce render commands.
   */
  private renderBackend: IRenderBackend | null = null;

  /**
   * Registered renderers implementing IRenderer interface.
   * These generate render commands for entities.
   */
  private renderers: IRenderer[] = [];

  /**
   * Persistent render command buffer.
   * Commands are cached per-entity and only regenerated when APPEARANCE is dirty.
   */
  private renderBuffer: RenderCommandBuffer = new RenderCommandBuffer();

  /**
   * Callback for requesting entity resync from server.
   * Called when we receive an update for an unknown entity.
   * Fire-and-forget (Promise not awaited).
   */
  private _resyncCallback: ResyncCallback | null = null;

  /**
   * Set of entity IDs we've already requested resync for.
   * Prevents duplicate requests for the same entity.
   */
  private _pendingResyncs: Set<EntityId> = new Set();

  /**
   * Camera viewport configuration for client-side rendering.
   */
  private _cameraConfig: CameraViewportConfig | null = null;

  /**
   * Entity ID of the client's main entity (the one being followed by the camera).
   * Set externally when the client joins and receives their player entity.
   */
  private _mainEntityId: EntityId | null = null;

  /** Syncs scope container hierarchy with the render backend when supported. */
  private _scopeRenderSync: ScopeRenderTreeSync | null = null;

  constructor(config: ReplicatedWorldConfig = {}) {
    super();
    this.systemsEnabled = config.enableSystems ?? false;
  }

  /**
   * Set the render backend for CLIENT-side rendering.
   */
  setRenderBackend(backend: IRenderBackend): void {
    this.renderBackend = backend;

    const host = asScopeRenderHost(backend);
    if (host) {
      this._scopeRenderSync = new ScopeRenderTreeSync(host, this.getRootScope().id);
      this._scopeRenderSync.markRegistered(this.getRootScope().id);
    } else {
      this._scopeRenderSync = null;
    }
  }

  /**
   * Get the render backend (for external access if needed).
   */
  getRenderBackend(): IRenderBackend | null {
    return this.renderBackend;
  }

  /**
   * Get the last received server tick
   */
  getServerTick(): number {
    return this.serverTick;
  }

  /**
   * Set the callback for requesting entity resync from server.
   * 
   * This callback is fired (fire-and-forget, not awaited) when:
   * - We receive a set_component operation for an entity we don't have
   * - The entity may have been cleaned up by the camera system
   * 
   * The callback should send a resync request to the server, which will
   * respond with a full create_entity operation.
   * 
   * @param callback The resync callback (returns Promise but not awaited)
   */
  setResyncCallback(callback: ResyncCallback | null): void {
    this._resyncCallback = callback;
  }

  /**
   * Set the camera viewport configuration.
   * Used by the camera transform and cleanup systems.
   */
  setCameraConfig(config: CameraViewportConfig | null): void {
    this._cameraConfig = config;
  }

  /**
   * Get the current camera configuration.
   */
  getCameraConfig(): CameraViewportConfig | null {
    return this._cameraConfig;
  }

  /**
   * Set the ID of the client's main entity (followed by camera).
   * @param entityId The entity ID, or null to clear
   */
  setMainEntityId(entityId: EntityId | null): void {
    this._mainEntityId = entityId;
  }

  /**
   * Get the client's main entity ID.
   */
  getMainEntityId(): EntityId | null {
    return this._mainEntityId;
  }

  /**
   * Get the client's main entity.
   */
  getMainEntity(): Entity | null {
    if (!this._mainEntityId) return null;
    return this._getEntitiesMap().get(this._mainEntityId) ?? null;
  }

  /**
   * Clear a pending resync request (called when entity is created).
   */
  clearPendingResync(entityId: EntityId): void {
    this._pendingResyncs.delete(entityId);
  }

  /**
   * Get the render command buffer (for cleanup systems).
   */
  getRenderBuffer(): RenderCommandBuffer {
    return this.renderBuffer;
  }

  /**
   * Register a system.
   * 
   * - CLIENT systems are always registered (they only run on client)
   * - BOTH systems are registered if systemsEnabled is true (for client prediction)
   * - SERVER systems are never registered (they only run on server)
   * 
   * For rendering, use registerRenderer() with IRenderer implementations.
   */
  override registerSystem(system: ISystem): void {
    const side = getSystemSide(system.constructor);

    // CLIENT systems always run on client
    if (side === SystemSide.CLIENT) {
      super.registerSystem(system);
    }
    // BOTH systems run on client only if systemsEnabled (client prediction)
    else if (this.systemsEnabled && side === SystemSide.BOTH) {
      super.registerSystem(system);
    }
    // SERVER systems never run on client - silently ignore
  }

  /**
   * Register a renderer.
   * 
   * Renderers implement IRenderer and generate render commands for entities.
   * They are called during the render loop for entities with dirty APPEARANCE.
   */
  registerRenderer(renderer: IRenderer): void {
    this.renderers.push(renderer);
    // Sort by phase, then priority within phase
    this.renderers.sort((a, b) => {
      if (a.phase !== b.phase) return a.phase - b.phase;
      return a.priority - b.priority;
    });

    const worldAware = renderer as IRenderer & { setWorld?: (world: ReplicatedWorld) => void };
    worldAware.setWorld?.(this);
  }

  /**
   * Remove an entity from the world.
   * Also clears render commands for the entity from the persistent buffer.
   */
  override removeEntity(entityId: string): Entity | undefined {
    // Clear render commands for this entity before removal
    this.renderBuffer.clearEntityCommands(entityId);
    this.renderBuffer.clearEntityCommands(`${entityId}_taskprogress`);
    
    return super.removeEntity(entityId);
  }

  /**
   * Enqueue an event for system dispatch.
   * 
   * On ReplicatedWorld, also emits to ClassEventEmitter immediately so that
   * React hooks and other direct subscribers receive the event right away.
   * This enables UI reactivity for events emitted by client-side systems.
   * 
   * @param event The event to enqueue
   */
  override enqueueEvent(event: BaseEvent): void {
    // Emit to ClassEventEmitter immediately for direct subscribers (UI hooks, tests)
    const eventClass = event.constructor as EventClass;
    this.emitInstance(eventClass, event);
    
    // Queue for system dispatch in the next tick
    super.enqueueEvent(event);
  }

  /**
   * Update the world.
   * 
   * - Always runs registered systems (CLIENT systems are always registered,
   *   BOTH systems only if systemsEnabled)
   * - Always runs renderers (if render backend is set)
   * - Executes render commands on the backend
   * 
   * @param dt Delta time in milliseconds
   */
  override async update(dt: number): Promise<void> {
    // Always run registered systems - registerSystem already filters by side
    // CLIENT systems are always registered, BOTH systems only if systemsEnabled
    await super.update(dt);

    // Run renderers (always, if backend is set)
    if (this.renderBackend && this.renderers.length > 0) {
      this.executeRenderers();
    }
  }

  /**
   * Execute renderers and push commands to the backend.
   * 
   * Only regenerates commands for entities with dirty APPEARANCE flag.
   * Cached commands are reused for non-dirty entities.
   */
  private executeRenderers(): void {
    if (!this.renderBackend) return;

    // Update camera transform if configured
    this.updateCameraTransform();

    this._scopeRenderSync?.sync(this._getEntitiesMap().values());

    // Begin render frame
    this.renderBackend.beginFrame?.();

    // Call beginFrame on each renderer
    for (const renderer of this.renderers) {
      renderer.beginFrame?.(this.renderBuffer);
    }

    // Process only entities with dirty APPEARANCE (or RENDER which includes APPEARANCE)
    for (const entity of this._getEntitiesMap().values()) {
      if (entity === this._getRoot()) continue;

      // Only regenerate commands for dirty entities
      if (entity.isDirty(DirtyFlag.APPEARANCE)) {
        // Clear existing commands for this entity before regenerating
        this.renderBuffer.clearEntityCommands(entity.id);

        // Call gather on ALL renderers - they self-filter via hasComponent
        for (const renderer of this.renderers) {
          renderer.gather(entity, this.renderBuffer);
        }

        // Clear the APPEARANCE dirty flag after processing
        entity.clearDirty(DirtyFlag.APPEARANCE);
      }
    }

    // Call endFrame on each renderer
    for (const renderer of this.renderers) {
      renderer.endFrame?.(this.renderBuffer);
    }

    // Execute all cached render commands (includes both new and previously cached)
    for (const command of this.renderBuffer.commands()) {
      this.renderBackend.execute(command);
    }

    // End render frame
    this.renderBackend.endFrame?.();
  }

  /**
   * Update the camera transform on the render backend.
   * Centers the camera on the main entity if configured.
   */
  private updateCameraTransform(): void {
    if (!this.renderBackend?.setCameraTransform || !this._cameraConfig) return;

    const mainEntity = this.getMainEntity();
    if (!mainEntity) return;

    // Import PositionComponent dynamically to avoid circular dependency
    // We check for x, y properties instead
    const pos = mainEntity.components.get('PositionComponent') as { x: number; y: number } | undefined;
    if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') return;

    const transform: CameraTransform = {
      offsetX: pos.x,
      offsetY: pos.y,
      zoom: this._cameraConfig.zoom,
    };

    this.renderBackend.setCameraTransform(transform);
  }

  /**
   * Apply full world state from initial sync.
   * This clears existing entities and recreates the full graph.
   * 
   * @param entities Serialized entity data from WorldState message
   */
  applyWorldState(entities: SerializedEntity[]): void {
    // Clear all existing entities (except root)
    const toRemove: string[] = [];
    for (const entity of this._getEntitiesMap().values()) {
      if (entity !== this._getRoot()) {
        toRemove.push(entity.id);
      }
    }
    for (const entityId of toRemove) {
      this.removeEntity(entityId);
    }

    // First pass: create all entities with their components and register slots
    const entityMap = new Map<string, Entity>();
    const slotAssignments: Array<{ entityId: string; parentId: string; slotId: string }> = [];
    
    for (const serialized of entities) {
      const entity = new Entity(serialized.id);
      
      // Deserialize and add components
      for (const componentData of Object.values(serialized.components)) {
        const component = autoDeserializeComponent(componentData);
        entity.addComponent(component);
      }
      
      // Register slots if this entity has any
      if (serialized.registeredSlots) {
        for (const slotId of serialized.registeredSlots) {
          entity.registerSlot(slotId);
        }
      }
      
      // Track slot assignments for later (after parent relationships are set)
      if (serialized.slotId && serialized.parentId) {
        slotAssignments.push({
          entityId: serialized.id,
          parentId: serialized.parentId,
          slotId: serialized.slotId,
        });
      }
      
      entityMap.set(entity.id, entity);
    }

    // Second pass: establish parent-child relationships and add to world
    for (const serialized of entities) {
      const entity = entityMap.get(serialized.id)!;
      
      // Check if this entity has a slot assignment (handled in third pass)
      const hasSlotAssignment = serialized.slotId && serialized.parentId;
      
      if (!hasSlotAssignment) {
        // Regular parent-child relationship
        if (serialized.parentId) {
          const parent = entityMap.get(serialized.parentId);
          if (parent) {
            entity.setParent(parent);
          } else {
            // Parent not in this batch, must be root
            entity.setParent(this._getRoot());
          }
        } else {
          entity.setParent(this._getRoot());
        }
      }
      
      this.createEntity(entity);
      
      // Mark as needing render command generation
      entity.markDirty(DirtyFlag.APPEARANCE);
    }
    
    // Third pass: set up slot relationships
    for (const assignment of slotAssignments) {
      const entity = entityMap.get(assignment.entityId);
      const parent = entityMap.get(assignment.parentId);
      
      if (entity && parent && parent.hasSlot(assignment.slotId)) {
        parent.setChildInSlot(assignment.slotId, entity);
      }
    }

    this._scopeRenderSync?.reset();
    this._scopeRenderSync?.sync(this._getEntitiesMap().values());
  }

  /**
   * Apply a batch of operations from the server.
   * Operations are applied in order to maintain consistency.
   * 
   * @param operations Array of operations from OperationBatch message
   */
  applyOperations(operations: NetworkOperation[]): void {
    for (const op of operations) {
      this.applyOperation(op);
      // Track the latest server tick
      if (op.serverTick > this.serverTick) {
        this.serverTick = op.serverTick;
      }
    }

    this._scopeRenderSync?.sync(this._getEntitiesMap().values());
    this.flushUIState();
  }

  /**
   * Emit UIComponentChangedEvent for entities marked UI-dirty.
   * Mirrors UIStateSystem so React hooks update immediately after operation batches.
   */
  private flushUIState(): void {
    for (const entity of this._getEntitiesMap().values()) {
      if (entity === this._getRoot()) continue;
      if (!entity.isDirty(DirtyFlag.UI)) continue;

      for (const component of entity.components.values()) {
        const componentDirtyFlag = getDirtyFlagForComponent(component);
        if ((componentDirtyFlag & DirtyFlag.UI) !== 0) {
          const componentClass = component.constructor as ComponentClass;
          this.emitInstance(
            UIComponentChangedEvent,
            new UIComponentChangedEvent(entity.id, componentClass, Math.random()),
          );
        }
      }

      entity.clearDirty(DirtyFlag.UI);
    }
  }

  /**
   * Apply a single operation
   */
  private applyOperation(op: NetworkOperation): void {
    switch (op.op) {
      case 'create_entity':
        this.applyCreateEntity(op);
        break;
      case 'delete_entity':
        this.applyDeleteEntity(op);
        break;
      case 'set_component':
        this.applySetComponent(op);
        break;
      case 'remove_component':
        this.applyRemoveComponent(op);
        break;
      case 'move_entity':
        this.applyMoveEntity(op);
        break;
    }
  }

  private applyCreateEntity(op: { 
    entityId: string; 
    parentId: string | null; 
    slotId?: string | null;
    components: SerializedComponent[];
    registeredSlots?: string[];
  }): void {
    // Clear any pending resync request for this entity
    this._pendingResyncs.delete(op.entityId);
    
    // A create can follow a WorldState that already held the entity; it carries the newer state.
    if (this._getEntitiesMap().has(op.entityId)) {
      this.refreshEntity(op);
      return;
    }

    const entity = new Entity(op.entityId);
    
    // Add components
    for (const componentData of op.components) {
      try {
        const component = autoDeserializeComponent(componentData);
        entity.addComponent(component);
      } catch (err) {
        console.error(`[ReplicatedWorld] Failed to deserialize ${componentData.type}:`, err);
      }
    }
    
    // Register slots if this entity has any
    if (op.registeredSlots) {
      for (const slotId of op.registeredSlots) {
        entity.registerSlot(slotId);
      }
    }

    // Set parent (either via slot or regular parent-child)
    if (op.parentId) {
      const parent = this._getEntitiesMap().get(op.parentId);
      if (parent) {
        // If slotId is specified, use setChildInSlot
        if (op.slotId && parent.hasSlot(op.slotId)) {
          // First add to world, then set slot relationship
          this.createEntity(entity);
          entity.markDirty(DirtyFlag.APPEARANCE);
          parent.setChildInSlot(op.slotId, entity);
          return;
        } else {
          entity.setParent(parent);
        }
      } else {
        entity.setParent(this._getRoot());
      }
    } else {
      entity.setParent(this._getRoot());
    }

    this.createEntity(entity);
    
    // Mark as needing render command generation
    entity.markDirty(DirtyFlag.APPEARANCE);
  }

  /** Components the create omits are kept: ownership filtering can leave out ones the client was sent before. */
  private refreshEntity(op: {
    entityId: string;
    parentId: string | null;
    slotId?: string | null;
    components: SerializedComponent[];
    registeredSlots?: string[];
  }): void {
    const entity = this._getEntitiesMap().get(op.entityId)!;
    for (const component of op.components) this.applySetComponent({ entityId: op.entityId, component });
    for (const slotId of op.registeredSlots ?? []) {
      if (!entity.hasSlot(slotId)) entity.registerSlot(slotId);
    }
    const parent = op.parentId ? this._getEntitiesMap().get(op.parentId) : this._getRoot();
    const slotId = op.slotId ?? null;
    if (parent && (entity.parent !== parent || (entity.parent.getSlotForChild(entity) ?? null) !== slotId)) {
      this.applyMoveEntity({ entityId: op.entityId, newParentId: op.parentId, slotId });
    }
  }

  private applyDeleteEntity(op: { entityId: string }): void {
    this.removeEntity(op.entityId);
  }

  private applySetComponent(op: { entityId: string; component: SerializedComponent }): void {
    const entity = this._getEntitiesMap().get(op.entityId);
    if (!entity) {
      // Entity unknown - request resync from server (fire-and-forget)
      if (this._resyncCallback && !this._pendingResyncs.has(op.entityId)) {
        this._pendingResyncs.add(op.entityId);
        void this._resyncCallback(op.entityId);
      }
      return;
    }

    try {
      const component = autoDeserializeComponent(op.component);
      
      // addComponent handles both add and replace via the internal map
      entity.addComponent(component);

      // Mark dirty with the component's own dirty flag (not ALL, to avoid spurious UI updates)
      const componentDirtyFlag = getDirtyFlagForComponent(component);
      entity.markDirty(componentDirtyFlag);
    } catch (err) {
      console.error(`[ReplicatedWorld] Failed to deserialize ${op.component.type}:`, err);
    }
  }

  private applyRemoveComponent(op: { entityId: string; componentType: string }): void {
    const entity = this._getEntitiesMap().get(op.entityId);
    if (!entity) {
      console.warn(`[ReplicatedWorld] Entity ${op.entityId} not found for remove_component`);
      return;
    }

    // Look up the component class from SerializationRegistry
    const metadata = SerializationRegistry.getComponentMetadata(op.componentType);
    if (!metadata?.componentClass) {
      console.warn(`[ReplicatedWorld] Unknown component type: ${op.componentType}`);
      return;
    }

    // Get the component's dirty flag before removing it
    const existingComponent = entity.getComponent(metadata.componentClass);
    const componentDirtyFlag = existingComponent 
      ? getDirtyFlagForComponent(existingComponent) 
      : DirtyFlag.ALL; // Fallback if component not found

    entity.removeComponent(metadata.componentClass);

    if (op.componentType === 'TaskProgressComponent') {
      this.renderBuffer.clearEntityCommands(`${op.entityId}_taskprogress`);
      entity.markDirty(DirtyFlag.APPEARANCE | DirtyFlag.UI);
    } else {
      entity.markDirty(componentDirtyFlag);
    }
  }

  private applyMoveEntity(op: { entityId: string; newParentId: string | null; slotId?: string | null }): void {
    const entity = this._getEntitiesMap().get(op.entityId);
    
    if (!entity) {
      console.warn(`[ReplicatedWorld] Entity ${op.entityId} not found for move_entity`);
      return;
    }
    
    // Determine new parent (null means root)
    const newParent = op.newParentId ? this._getEntitiesMap().get(op.newParentId) : this._getRoot();
    
    if (!newParent) {
      console.warn(`[ReplicatedWorld] New parent ${op.newParentId} not found for move_entity`);
      return;
    }

    // If moving into a slot, use setChildInSlot
    if (op.slotId && newParent.hasSlot(op.slotId)) {
      newParent.setChildInSlot(op.slotId, entity);
    } else {
      // Unslotted move - remove from current parent and add to new parent
      if (entity.parent && entity.parent !== newParent) {
        // Get current slot to properly remove
        const currentSlot = entity.parent.getSlotForChild(entity);
        if (currentSlot) {
          entity.parent.setChildInSlot(currentSlot, null);
        } else {
          entity.parent.removeChild(entity.id);
        }
      }
      
      // Add to new parent (if not already there)
      if (entity.parent !== newParent) {
        newParent.addChild(entity);
      }
    }
    
    // Mark appearance dirty to update rendering
    entity.markDirty(DirtyFlag.APPEARANCE);
    
    // Mark new parent UI-dirty so inventory UI updates
    newParent.markDirty(DirtyFlag.UI);
  }

  /**
   * Get all entities (excluding root) - useful for rendering
   */
  getAllEntities(): Entity[] {
    const entities: Entity[] = [];
    for (const entity of this._getEntitiesMap().values()) {
      if (entity !== this._getRoot()) {
        entities.push(entity);
      }
    }
    return entities;
  }

  /**
   * Get entity count (excluding root)
   */
  getEntityCount(): number {
    return this._getEntitiesMap().size - 1; // Exclude root
  }

}

/**
 * Builder for ReplicatedWorld
 */
export class ReplicatedWorldBuilder {
  private enableSystems = false;
  private renderBackend: IRenderBackend | null = null;
  private renderers: IRenderer[] = [];
  private cameraConfig: CameraViewportConfig | null = null;
  private resyncCallback: ResyncCallback | null = null;

  static create(): ReplicatedWorldBuilder {
    return new ReplicatedWorldBuilder();
  }

  withSystems(enabled = true): this {
    this.enableSystems = enabled;
    return this;
  }

  /**
   * Set the render backend for CLIENT-side rendering.
   * This enables renderers to run and produce render commands.
   */
  withRenderBackend(backend: IRenderBackend): this {
    this.renderBackend = backend;
    return this;
  }

  /**
   * Register a renderer implementing IRenderer.
   * Renderers generate render commands for entities with dirty APPEARANCE.
   */
  withRenderer(renderer: IRenderer): this {
    this.renderers.push(renderer);
    return this;
  }

  /**
   * Set the camera viewport configuration.
   * Enables camera transform on the render backend.
   */
  withCameraConfig(config: CameraViewportConfig): this {
    this.cameraConfig = config;
    return this;
  }

  /**
   * Set the resync callback for requesting entity resync from server.
   */
  withResyncCallback(callback: ResyncCallback): this {
    this.resyncCallback = callback;
    return this;
  }

  build(): ReplicatedWorld {
    const world = new ReplicatedWorld({
      enableSystems: this.enableSystems,
    });

    if (this.renderBackend) {
      world.setRenderBackend(this.renderBackend);
    }

    for (const renderer of this.renderers) {
      world.registerRenderer(renderer);
    }

    if (this.cameraConfig) {
      world.setCameraConfig(this.cameraConfig);
    }

    if (this.resyncCallback) {
      world.setResyncCallback(this.resyncCallback);
    }

    return world;
  }
}


