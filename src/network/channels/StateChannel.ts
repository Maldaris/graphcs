import {
  Entity,
  World,
  DirtyFlag,
  isDirty,
  filterEntitiesForRecipient,
  getComponentOwnership,
  getDirtyFlagForComponent,
  isComponentVisible,
  BaseComponent,
  ReadVisibility,
  WhitelistChecker,
  ComponentOwnership,
} from '../../core';
import { autoSerializeComponent, canAutoSerialize, SerializationRegistry } from '../../serialization';
import {
  ChannelType,
  MessageEnvelope,
  StatePayload,
  SerializedEntity,
  SerializedComponent,
} from '../messages/types';
import { MessageFactory } from '../messages/factory';
import { WorldState, OperationBatch, NetworkOperation, NetworkOperationFactory } from '../messages/state';
import { ServerChannel } from './Channel';
import { VisibilityFilter } from '../visibility/SpatialVisibilityFilter';

const pairKey = (entityId: string, componentType: string) => `${entityId}\0${componentType}`;

function splitPair(key: string): [string, string] {
  const cut = key.indexOf('\0');
  return [key.slice(0, cut), key.slice(cut + 1)];
}

/**
 * Serialize a component to wire format
 */
function serializeComponent(component: BaseComponent): SerializedComponent {
  return autoSerializeComponent(component) as SerializedComponent;
}

/**
 * Configuration for state channel
 */
export type StateChannelConfig = {
  /** Sync rate in Hz (default: 20) */
  syncRate?: number;
  /** Whether to use dirty flag-based delta sync */
  useDirtyFlagSync?: boolean;
  /** Whether to filter by ownership rules */
  useOwnershipFiltering?: boolean;
  /** Whether to send full state on client join */
  sendFullStateOnJoin?: boolean;
};

/** Data stored for pending entity creations - derives from SerializedEntity but uses array for components */
export type PendingCreateData = Omit<SerializedEntity, 'id' | 'components'> & {
  components: SerializedComponent[];
};

/**
 * Server-side state channel for entity synchronization.
 * Handles world state snapshots and operation-based delta updates.
 */
export class StateChannel implements ServerChannel<StatePayload, StatePayload> {
  readonly channelType = ChannelType.STATE;
  
  world: World;
  config: StateChannelConfig;
  messages: MessageFactory;
  serverTick = 0;
  
  /** Pending delete operations (entity was removed from world) */
  pendingDeletes = new Set<string>();
  
  /** Pending create operations with their initial state (entity was added to world) */
  pendingCreates = new Map<string, PendingCreateData>();
  
  /** Pending component removal operations (component was removed from entity) */
  pendingComponentRemovals = new Map<string, Set<string>>(); // entityId -> componentTypes
  
  /** Pending move operations (entity changed parent/slot) */
  pendingMoves = new Map<string, { newParentId: string | null; slotId: string | null }>();
  
  sendCallback: ((clientId: string, data: string) => void) | null = null;
  broadcastCallback: ((data: string) => void) | null = null;
  
  /** Optional visibility filter for camera-based entity filtering */
  private _visibilityFilter: VisibilityFilter | null = null;

  /** Decides WHITELIST reads. Without one, WHITELIST components reach no client. */
  private _whitelistChecker: WhitelistChecker | null = null;

  /** Per client, the `entityId\0componentType` WHITELIST pairs it was last sent. */
  private _whitelistSeen = new Map<string, Set<string>>();

  constructor(world: World, messages: MessageFactory, config: StateChannelConfig = {}) {
    this.world = world;
    this.messages = messages;
    this.config = {
      syncRate: 20,
      useDirtyFlagSync: true,
      useOwnershipFiltering: true,
      sendFullStateOnJoin: true,
      ...config,
    };
  }

  /**
   * Set the send callback for directed messages
   */
  setSendCallback(callback: (clientId: string, data: string) => void): void {
    this.sendCallback = callback;
  }

  /**
   * Set the broadcast callback for all-client messages
   */
  setBroadcastCallback(callback: (data: string) => void): void {
    this.broadcastCallback = callback;
  }

  /**
   * Set the visibility filter for camera-based entity filtering.
   * When set, entities are filtered by spatial proximity to client's main entity.
   */
  setVisibilityFilter(filter: VisibilityFilter | null): void {
    this._visibilityFilter = filter;
  }

  /**
   * Set the checker for WHITELIST components. A pair that becomes visible is sent whole on the next sync,
   * and one that stops being visible is removed from that client.
   */
  setWhitelistChecker(checker: WhitelistChecker | null): void {
    this._whitelistChecker = checker;
    this._whitelistSeen.clear();
  }

  getWhitelistChecker(): WhitelistChecker | null {
    return this._whitelistChecker;
  }

  /**
   * Get the current visibility filter.
   */
  getVisibilityFilter(): VisibilityFilter | null {
    return this._visibilityFilter;
  }

  /**
   * State channel doesn't receive messages from clients
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  handleMessage(_clientId: string, _envelope: MessageEnvelope<StatePayload>): void {
    // State flows server -> client only
  }

  canHandle(envelope: MessageEnvelope<unknown>): boolean {
    return envelope.channel === ChannelType.STATE;
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  shouldSendTo(_clientId: string, _message: StatePayload): boolean {
    // Filtering is done per-entity in sendUpdates
    return true;
  }

  /**
   * Track an entity removal for the next sync
   */
  trackEntityRemoval(entityId: string): void {
    this.pendingDeletes.add(entityId);
    // Remove from pending creates if it was just created this tick
    this.pendingCreates.delete(entityId);
  }

  /**
   * Track an entity creation for the next sync
   * @param entity The newly created entity
   */
  trackEntityCreation(entity: Entity): void {
    // console.log('[StateChannel] Tracking entity creation:', entity.id);
    const components: SerializedComponent[] = [];
    for (const component of entity.components.values()) {
      if (!canAutoSerialize(component)) {
        continue;
      }
      components.push(serializeComponent(component));
    }
    
    // Get slot ID if this entity is in a parent's named slot
    const slotId = entity.parent?.getSlotForChild(entity) ?? null;
    
    // Get registered slots if this entity has any
    const registeredSlots = entity.getRegisteredSlots();
    
    this.pendingCreates.set(entity.id, {
      parentId: entity.parent?.id ?? null,
      slotId,
      components,
      registeredSlots: registeredSlots.length > 0 ? registeredSlots : undefined,
    });
  }

  /**
   * Track a component removal for the next sync
   * @param entityId The entity the component was removed from
   * @param componentType The type name of the removed component
   */
  trackComponentRemoval(entityId: string, componentType: string): void {
    let removals = this.pendingComponentRemovals.get(entityId);
    if (!removals) {
      removals = new Set();
      this.pendingComponentRemovals.set(entityId, removals);
    }
    removals.add(componentType);
  }

  /**
   * Track an entity move (parent/slot change) for the next sync
   * @param entityId The entity that moved
   * @param newParentId The new parent entity ID (null if moved to root)
   * @param slotId The slot ID if moved into a named slot (null if unslotted)
   */
  trackEntityMove(entityId: string, newParentId: string | null, slotId: string | null): void {
    // Don't track moves for entities being created this tick (their create includes parent/slot)
    if (this.pendingCreates.has(entityId)) {
      // Update the pending create instead
      const createData = this.pendingCreates.get(entityId)!;
      createData.parentId = newParentId;
      createData.slotId = slotId;
      return;
    }
    
    this.pendingMoves.set(entityId, { newParentId, slotId });
  }

  /**
   * Send full world state to a specific client (e.g., on join)
   */
  sendWorldState(clientId: string): void {
    if (!this.sendCallback) return;

    const entities = this.appendRootIfNetworked(this.getWorldEntities());
    let entitiesMap = new Map(entities.map(e => [e.id, e]));

    // Apply visibility filtering first (camera-based spatial filter)
    if (this._visibilityFilter) {
      entitiesMap = this._visibilityFilter.filterEntitiesForClient(entitiesMap, clientId);
    }

    let serializedEntities: SerializedEntity[];

    if (this.config.useOwnershipFiltering) {
      const visibleComponentsMap = filterEntitiesForRecipient(entitiesMap, clientId, this._whitelistChecker ?? undefined);
      serializedEntities = this.serializeVisibleEntities(entitiesMap, visibleComponentsMap);
    } else {
      serializedEntities = this.serializeAllEntities(Array.from(entitiesMap.values()));
    }

    if (this._whitelistChecker) {
      this._whitelistSeen.set(clientId, this.whitelistPairs(entitiesMap, clientId));
    }

    const message = WorldState.Builder.create()
      .withEntities(serializedEntities)
      .withServerTick(this.serverTick)
      .send(this.messages);
    this.sendCallback(clientId, JSON.stringify(message));
    
    // Note: We intentionally don't clear pendingCreates here, even though this client
    // just received these entities. Clearing would cause other connected clients to
    // miss entities created between their WorldState and the next sendUpdates().
    // The client handles duplicate create_entity by updating the existing entity.
  }

  /**
   * Send delta updates as operations to all connected clients
   * @param getConnectedClients Function to get list of connected client IDs
   */
  sendUpdates(getConnectedClients: () => string[]): void {
    this.serverTick++;

    const dirtyEntities = this.getDirtyEntities();
    const hasDeletes = this.pendingDeletes.size > 0;
    const hasCreates = this.pendingCreates.size > 0;
    const hasComponentRemovals = this.pendingComponentRemovals.size > 0;
    const hasMoves = this.pendingMoves.size > 0;

    if (dirtyEntities.length === 0 && !hasDeletes && !hasCreates && !hasComponentRemovals && !hasMoves && !this._whitelistChecker) {
      return;
    }

    const clients = getConnectedClients();

    // Build operations for each client (filtered by ownership)
    for (const clientId of clients) {
      const operations = this.buildOperationsForClient(
        clientId,
        dirtyEntities,
        this.pendingCreates,
        this.pendingDeletes,
        this.pendingComponentRemovals,
        this.pendingMoves
      );

      if (operations.length > 0) {
        const message = OperationBatch.Builder.create()
          .withOperations(operations)
          .withServerTick(this.serverTick)
          .send(this.messages);
        this.sendCallback?.(clientId, JSON.stringify(message));
      }
    }

    // Clear pending state
    this.pendingDeletes.clear();
    this.pendingCreates.clear();
    this.pendingComponentRemovals.clear();
    this.pendingMoves.clear();
    this.clearDirtyFlags();
  }

  /**
   * Build operations for a specific client, respecting ownership and visibility filtering
   */
  buildOperationsForClient(
    clientId: string,
    dirtyEntities: Entity[],
    pendingCreates: Map<string, PendingCreateData>,
    pendingDeletes: Set<string>,
    pendingComponentRemovals: Map<string, Set<string>> = new Map(),
    pendingMoves: Map<string, { newParentId: string | null; slotId: string | null }> = new Map()
  ): NetworkOperation[] {
    const operations: NetworkOperation[] = [];
    const tick = this.serverTick;

    // 1. Delete operations (always visible - client needs to know to remove)
    for (const entityId of pendingDeletes) {
      operations.push(NetworkOperationFactory.deleteEntity(entityId, tick));
    }

    // 2. Component removal operations (only for visible entities)
    for (const [entityId, componentTypes] of pendingComponentRemovals) {
      // Check visibility if filter is set
      if (this._visibilityFilter && !this._visibilityFilter.isEntityVisibleToClient(entityId, clientId)) {
        continue;
      }
      for (const componentType of componentTypes) {
        operations.push(NetworkOperationFactory.removeComponent(entityId, componentType, tick));
      }
    }

    // 3. Move operations (entity changed parent/slot)
    for (const [entityId, moveData] of pendingMoves) {
      // Check visibility if filter is set
      if (this._visibilityFilter && !this._visibilityFilter.isEntityVisibleToClient(entityId, clientId)) {
        continue;
      }
      operations.push(NetworkOperationFactory.moveEntity(
        entityId,
        moveData.newParentId,
        tick,
        moveData.slotId
      ));
    }

    // 4. Create operations (filtered by visibility and ownership)
    for (const [entityId, createData] of pendingCreates) {
      // Check visibility if filter is set
      if (this._visibilityFilter && !this._visibilityFilter.isEntityVisibleToClient(entityId, clientId)) {
        continue;
      }

      // Get the entity to check component visibility
      const entity = this.world.getEntities().get(entityId);
      if (!entity) continue;

      let visibleComponents: SerializedComponent[];
      
      if (this.config.useOwnershipFiltering) {
        const entitiesMap = new Map([[entityId, entity]]);
        const visibleComponentsMap = filterEntitiesForRecipient(entitiesMap, clientId, this._whitelistChecker ?? undefined);
        const visible = visibleComponentsMap.get(entityId) ?? [];
        visibleComponents = visible.map(c => serializeComponent(c));
      } else {
        visibleComponents = createData.components;
      }

      if (visibleComponents.length > 0) {
        // Re-fetch registeredSlots from current entity state (may have changed since tracking)
        const currentRegisteredSlots = entity.getRegisteredSlots();
        // Re-fetch slotId in case parent relationship changed
        const currentSlotId = entity.parent?.getSlotForChild(entity) ?? createData.slotId;
        
        operations.push(NetworkOperationFactory.createEntity(
          entityId,
          entity.parent?.id ?? createData.parentId,
          visibleComponents,
          tick,
          currentSlotId,
          currentRegisteredSlots.length > 0 ? currentRegisteredSlots : undefined
        ));
      }
    }

    // 5. Component update operations (for dirty entities, filtered by visibility)
    let entitiesMap = new Map(dirtyEntities.map(e => [e.id, e]));
    
    // Apply visibility filtering first (camera-based spatial filter)
    if (this._visibilityFilter) {
      entitiesMap = this._visibilityFilter.filterEntitiesForClient(entitiesMap, clientId);
    }
    
    let visibleComponentsMap: Map<string, BaseComponent[]>;
    if (this.config.useOwnershipFiltering) {
      visibleComponentsMap = filterEntitiesForRecipient(entitiesMap, clientId, this._whitelistChecker ?? undefined);
    } else {
      visibleComponentsMap = new Map();
      for (const [entityId, entity] of entitiesMap) {
        visibleComponentsMap.set(entityId, Array.from(entity.components.values()));
      }
    }

    const updated = new Set<string>();
    for (const [entityId, visibleComponents] of visibleComponentsMap) {
      // Skip if this entity was just created (already handled above)
      if (pendingCreates.has(entityId)) continue;

      const entity = entitiesMap.get(entityId)!;

      // Only serialize components whose dirty flag matches
      for (const component of visibleComponents) {
        if (!canAutoSerialize(component)) {
          continue;
        }

        const componentDirtyFlag = getDirtyFlagForComponent(component);
        
        if (isDirty(entity.dirtyFlags, componentDirtyFlag)) {
          const serialized = serializeComponent(component);
          // DEBUG: Log TurfAppearance serialization
          if (component.type === 'TurfAppearance') {
            console.log(`[StateChannel] Serializing TurfAppearance for ${entityId}: state=${JSON.stringify((serialized as Record<string, unknown>).state)}`);
          }
          operations.push(NetworkOperationFactory.setComponent(
            entityId,
            serialized,
            tick
          ));
          updated.add(pairKey(entityId, component.type));
        }
      }
    }

    if (this._whitelistChecker && this.config.useOwnershipFiltering) {
      this.diffWhitelist(clientId, operations, updated, pendingCreates, pendingDeletes, pendingComponentRemovals);
    }

    return operations;
  }

  /** Every WHITELIST pair in `entities` the checker currently allows for `clientId`. */
  private whitelistPairs(entities: Map<string, Entity>, clientId: string): Set<string> {
    const pairs = new Set<string>();
    const checker = this._whitelistChecker ?? undefined;
    for (const [entityId, entity] of entities) {
      for (const component of entity.components.values()) {
        const componentClass = component.constructor as { name: string; ownership?: ComponentOwnership };
        if (getComponentOwnership(entity, componentClass).read !== ReadVisibility.WHITELIST) continue;
        if (!canAutoSerialize(component)) continue;
        if (isComponentVisible(entity, componentClass, clientId, checker)) pairs.add(pairKey(entityId, component.type));
      }
    }
    return pairs;
  }

  /** Adds whole components for pairs that came into view and removals for pairs that left it. */
  private diffWhitelist(
    clientId: string,
    operations: NetworkOperation[],
    updated: Set<string>,
    pendingCreates: Map<string, PendingCreateData>,
    pendingDeletes: Set<string>,
    pendingComponentRemovals: Map<string, Set<string>>,
  ): void {
    let entities = new Map(this.getWorldEntities().map(e => [e.id, e]));
    if (this._visibilityFilter) {
      entities = this._visibilityFilter.filterEntitiesForClient(entities, clientId);
    }
    const current = this.whitelistPairs(entities, clientId);
    const seen = this._whitelistSeen.get(clientId) ?? new Set<string>();
    const tick = this.serverTick;
    for (const key of current) {
      if (seen.has(key) || updated.has(key)) continue;
      const [entityId, componentType] = splitPair(key);
      if (pendingCreates.has(entityId)) continue;
      const component = entities.get(entityId)?.components.get(componentType);
      if (component) operations.push(NetworkOperationFactory.setComponent(entityId, serializeComponent(component), tick));
    }
    for (const key of seen) {
      if (current.has(key)) continue;
      const [entityId, componentType] = splitPair(key);
      if (pendingDeletes.has(entityId) || pendingComponentRemovals.get(entityId)?.has(componentType)) continue;
      if (!this.world.getEntities().has(entityId)) continue;
      operations.push(NetworkOperationFactory.removeComponent(entityId, componentType, tick));
    }
    this._whitelistSeen.set(clientId, current);
  }

  /**
   * Get sync interval in milliseconds
   */
  getSyncInterval(): number {
    return 1000 / (this.config.syncRate ?? 20);
  }

  /**
   * Get current server tick
   */
  getServerTick(): number {
    return this.serverTick;
  }

  getWorldEntities(): Entity[] {
    const entities: Entity[] = [];
    for (const entity of this.world.getEntities().values()) {
      if (entity !== this.world.getRoot()) {
        entities.push(entity);
      }
    }
    return entities;
  }

  /** Root scope is normally excluded from replication; include when it carries networked components. */
  private rootHasNetworkedComponents(): boolean {
    const root = this.world.getRoot();
    for (const component of root.components.values()) {
      if (SerializationRegistry.getComponentMetadata(component.type)) {
        return true;
      }
    }
    return false;
  }

  private appendRootIfNetworked(entities: Entity[]): Entity[] {
    if (!this.rootHasNetworkedComponents()) {
      return entities;
    }
    const root = this.world.getRoot();
    if (entities.some((entity) => entity.id === root.id)) {
      return entities;
    }
    return [root, ...entities];
  }

  getDirtyEntities(): Entity[] {
    if (!this.config.useDirtyFlagSync) {
      return this.appendRootIfNetworked(this.getWorldEntities());
    }

    const dirty: Entity[] = [];
    const root = this.world.getRoot();
    for (const entity of this.world.getEntities().values()) {
      if (entity === root) {
        if (entity.dirtyFlags !== 0 && this.rootHasNetworkedComponents()) {
          dirty.push(entity);
        }
        continue;
      }
      if (entity.dirtyFlags !== 0) {
        dirty.push(entity);
      }
    }
    return dirty;
  }

  clearDirtyFlags(): void {
    for (const entity of this.world.getEntities().values()) {
      entity.clearDirty(DirtyFlag.ALL);
    }
  }

  // Keep these for WorldState serialization
  serializeVisibleEntities(
    entitiesMap: Map<string, Entity>,
    visibleComponentsMap: Map<string, BaseComponent[]>
  ): SerializedEntity[] {
    const serializedEntities: SerializedEntity[] = [];

    for (const [entityId, visibleComponents] of visibleComponentsMap) {
      const entity = entitiesMap.get(entityId)!;
      const components: Record<string, SerializedComponent> = {};

      for (const component of visibleComponents) {
        if (!canAutoSerialize(component)) {
          continue;
        }
        components[component.type] = serializeComponent(component);
      }

      // Get slot ID if this entity is in a parent's named slot
      const slotId = entity.parent?.getSlotForChild(entity) ?? null;
      
      // Get registered slots if this entity has any
      const registeredSlots = entity.getRegisteredSlots();

      serializedEntities.push({
        id: entity.id,
        parentId: entity.parent?.id ?? null,
        slotId,
        components,
        registeredSlots: registeredSlots.length > 0 ? registeredSlots : undefined,
      });
    }

    return serializedEntities;
  }

  serializeAllEntities(entities: Entity[]): SerializedEntity[] {
    return entities.map(entity => {
      const components: Record<string, SerializedComponent> = {};
      for (const component of entity.components.values()) {
        if (!canAutoSerialize(component)) {
          continue;
        }
        const serialized = serializeComponent(component);
        // DEBUG: Log TurfAppearance in WorldState
        if (component.type === 'TurfAppearance') {
          console.log(`[StateChannel] WorldState TurfAppearance for ${entity.id}: state=${JSON.stringify((serialized as Record<string, unknown>).state)}`);
        }
        components[component.type] = serialized;
      }
      
      // Get slot ID if this entity is in a parent's named slot
      const slotId = entity.parent?.getSlotForChild(entity) ?? null;
      
      // Get registered slots if this entity has any
      const registeredSlots = entity.getRegisteredSlots();
      
      return {
        id: entity.id,
        parentId: entity.parent?.id ?? null,
        slotId,
        components,
        registeredSlots: registeredSlots.length > 0 ? registeredSlots : undefined,
      };
    });
  }

  /**
   * Send a single entity to a specific client (for resync requests).
   * Sends a create_entity operation with full entity state.
   * 
   * @param clientId The client to send to
   * @param entityId The entity to resync
   * @returns true if entity was found and sent, false otherwise
   */
  sendEntityResync(clientId: string, entityId: string): boolean {
    if (!this.sendCallback) return false;

    const entity = this.world.getEntities().get(entityId);
    if (!entity) {
      console.warn(`[StateChannel] Resync requested for non-existent entity: ${entityId}`);
      return false;
    }

    // Serialize components (respecting ownership filtering)
    let visibleComponents: SerializedComponent[];
    
    if (this.config.useOwnershipFiltering) {
      const entitiesMap = new Map([[entityId, entity]]);
      const visibleComponentsMap = filterEntitiesForRecipient(entitiesMap, clientId, this._whitelistChecker ?? undefined);
      const visible = visibleComponentsMap.get(entityId) ?? [];
      visibleComponents = visible.map(c => serializeComponent(c));
    } else {
      visibleComponents = [];
      for (const component of entity.components.values()) {
        if (!canAutoSerialize(component)) {
          continue;
        }
        visibleComponents.push(serializeComponent(component));
      }
    }

    if (visibleComponents.length === 0) {
      console.warn(`[StateChannel] Resync for entity ${entityId} has no visible components for client ${clientId}`);
      return false;
    }

    // Get slot ID if this entity is in a parent's named slot
    const slotId = entity.parent?.getSlotForChild(entity) ?? null;
    
    // Get registered slots if this entity has any
    const registeredSlots = entity.getRegisteredSlots();

    // Build create_entity operation
    const operation = NetworkOperationFactory.createEntity(
      entityId,
      entity.parent?.id ?? null,
      visibleComponents,
      this.serverTick,
      slotId,
      registeredSlots.length > 0 ? registeredSlots : undefined
    );

    // Send as operation batch
    const message = OperationBatch.Builder.create()
      .withOperations([operation])
      .withServerTick(this.serverTick)
      .send(this.messages);
    this.sendCallback(clientId, JSON.stringify(message));

    return true;
  }

  /**
   * Builder for StateChannel
   */
  static Builder = class {
    world: World | null = null;
    messages: MessageFactory | null = null;
    syncRate = 20;
    useDirtyFlagSync = true;
    useOwnershipFiltering = true;
    sendFullStateOnJoin = true;
    visibilityFilter: VisibilityFilter | null = null;
    whitelistChecker: WhitelistChecker | null = null;

    static create(): InstanceType<typeof StateChannel.Builder> {
      return new StateChannel.Builder();
    }

    withWorld(world: World): this {
      this.world = world;
      return this;
    }

    withMessageFactory(messages: MessageFactory): this {
      this.messages = messages;
      return this;
    }

    withSyncRate(hz: number): this {
      this.syncRate = hz;
      return this;
    }

    withDirtyFlagSync(enabled = true): this {
      this.useDirtyFlagSync = enabled;
      return this;
    }

    withOwnershipFiltering(enabled = true): this {
      this.useOwnershipFiltering = enabled;
      return this;
    }

    withFullStateOnJoin(enabled = true): this {
      this.sendFullStateOnJoin = enabled;
      return this;
    }

    /**
     * Set a visibility filter for camera-based entity filtering.
     */
    withVisibilityFilter(filter: VisibilityFilter | null): this {
      this.visibilityFilter = filter;
      return this;
    }

    /**
     * Set the checker that decides WHITELIST component reads.
     */
    withWhitelistChecker(checker: WhitelistChecker | null): this {
      this.whitelistChecker = checker;
      return this;
    }

    build(): StateChannel {
      if (!this.world) {
        throw new Error('World is required for StateChannel');
      }
      if (!this.messages) {
        throw new Error('MessageFactory is required for StateChannel');
      }
      const channel = new StateChannel(this.world, this.messages, {
        syncRate: this.syncRate,
        useDirtyFlagSync: this.useDirtyFlagSync,
        useOwnershipFiltering: this.useOwnershipFiltering,
        sendFullStateOnJoin: this.sendFullStateOnJoin,
      });
      
      if (this.visibilityFilter) {
        channel.setVisibilityFilter(this.visibilityFilter);
      }
      if (this.whitelistChecker) {
        channel.setWhitelistChecker(this.whitelistChecker);
      }
      
      return channel;
    }
  };
}

