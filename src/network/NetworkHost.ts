import { Server as HttpServer } from 'http';
import { World } from '../core';
import {
  EntityCreatedEvent,
  EntityRemovedEvent,
  EntityMovedEvent,
  ComponentRemovedEvent,
} from '../core/WorldEvents';
import { ChildAddedEvent } from '../events/graph';
import { EntityScopeTransferEvent } from '../core/ScopeEvents';
import { ClientRefComponent } from '../components/ClientRef';
import { EventRegistry, deserializeEvent, SerializedEvent, BaseEvent, EventClass } from '../utils/EventTypes';
import { ServerTransport, TransportEventHandlers } from './transport/Transport';
import { WebSocketServerTransport } from './transport/WebSocketServerTransport';
import { StateChannel } from './channels/StateChannel';
import { MutatorChannel } from './channels/MutatorChannel';
import { ServerControlChannel, ControlChannelCallbacks } from './channels/ControlChannel';
import { ServerEventChannel } from './channels/EventChannel';
import { MessageFactory } from './messages/factory';
import { ClassEventEmitter } from './events/NetworkEvents';
import {
  ClientConnectEvent,
  ClientDisconnectEvent,
  ClientJoinRequestEvent,
  ClientJoinEvent,
  HostErrorEvent,
} from './events/events';
import { ChannelType, MessageEnvelope, AnyPayload, MutatorPayload, ControlPayload, EventPayload } from './messages/types';
import { CameraViewportConfig, EntityResyncRequestEvent } from './visibility/types';
import { SpatialVisibilityFilter } from './visibility/SpatialVisibilityFilter';
import { EntityId } from '../utils/EntityId';
import { Entity } from '../core/Entity';

/**
 * Configuration for NetworkHost
 */
export type NetworkHostConfig = {
  /** Port to listen on */
  port: number;
  /** State sync rate in Hz */
  syncRate?: number;
  /** Heartbeat interval in ms (0 = disabled) */
  heartbeatInterval?: number;
  /** Client timeout in ms */
  clientTimeout?: number;
  /** Environment for error handling */
  environment?: 'development' | 'production';
};

/**
 * Server-side network host that orchestrates all channels.
 * 
 * Uses EventEmitter pattern for event handling:
 * 
 * @example
 * ```typescript
 * const host = NetworkHost.Builder.create()
 *   .withPort(3000)
 *   .withWorld(world)
 *   .build();
 * 
 * // Use event class references - fully typed callbacks
 * host.on(ClientConnectEvent, (e) => console.log('Client connected:', e.clientId));
 * host.on(ClientJoinEvent, (e) => spawnPlayer(e.clientId, e.playerName));
 * host.on(ClientDisconnectEvent, (e) => removePlayer(e.clientId));
 * 
 * await host.start();
 * ```
 */
export class NetworkHost extends ClassEventEmitter {
  transport: ServerTransport;
  world: World;
  messages: MessageFactory;
  config: NetworkHostConfig;

  // Channels
  stateChannel: StateChannel;
  mutatorChannel: MutatorChannel;
  controlChannel: ServerControlChannel;
  eventChannel: ServerEventChannel;

  // Client tracking
  readyClients = new Set<string>();
  clientNames = new Map<string, string>();
  /** Cached scope ID per connected client (updated on join and scope transfer) */
  clientScopeIds = new Map<string, EntityId>();

  // Join request handlers (for async approval)
  private joinRequestHandler: ((clientId: string, playerName: string) => boolean | Promise<boolean>) | null = null;

  // Camera visibility filter
  private visibilityFilter: SpatialVisibilityFilter | null = null;
  private cameraConfig: CameraViewportConfig | null = null;

  // Timing
  serverTick = 0;
  lastSyncTime = 0;

  constructor(
    transport: ServerTransport,
    world: World,
    config: NetworkHostConfig
  ) {
    super();
    this.transport = transport;
    this.world = world;
    this.config = config;
    this.messages = new MessageFactory();
    
    // Bind the dispatch helper
    this._dispatchLifecycleEvent = this._dispatchLifecycleEvent.bind(this);

    // Create channels
    this.stateChannel = StateChannel.Builder.create()
      .withWorld(world)
      .withMessageFactory(this.messages)
      .withSyncRate(config.syncRate ?? 20)
      .withDirtyFlagSync(true)
      .withOwnershipFiltering(true)
      .build();

    this.mutatorChannel = MutatorChannel.Builder.create()
      .withWorld(world)
      .withMessageFactory(this.messages)
      .withEnvironment(config.environment ?? 'production')
      .build();

    const controlCallbacks: ControlChannelCallbacks = {
      onJoinRequest: async (clientId, playerName) => {
        // Dispatch lifecycle event to World and ClassEventEmitter
        this._dispatchLifecycleEvent(new ClientJoinRequestEvent(clientId, playerName));
        
        // Use handler if set, otherwise auto-approve
        const approved = this.joinRequestHandler 
          ? await this.joinRequestHandler(clientId, playerName)
          : true;
        
        if (approved) {
          this.readyClients.add(clientId);
          this.clientNames.set(clientId, playerName);
          this._dispatchLifecycleEvent(new ClientJoinEvent(clientId, playerName));
        }
        
        return approved;
      },
      // Called AFTER join_response is sent, so client has its clientId
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      onJoinApproved: (clientId, _playerName) => {
        // Send initial world state now that client knows its ID
        this.stateChannel.sendWorldState(clientId);
      },
      onLeave: (clientId, reason) => {
        this.handleClientDisconnect(clientId, reason);
      },
    };

    this.controlChannel = ServerControlChannel.Builder.create()
      .withMessageFactory(this.messages)
      .withHeartbeat(config.heartbeatInterval ?? 5000)
      .withClientTimeout(config.clientTimeout ?? 15000)
      .withCallbacks(controlCallbacks)
      .build();

    this.eventChannel = ServerEventChannel.Builder.create()
      .withMessageFactory(this.messages)
      .build();

    // Subscribe to World lifecycle events for network sync
    this.world.on(EntityCreatedEvent, (e: EntityCreatedEvent) => {
      this.stateChannel.trackEntityCreation(e.entity);
      this.updateClientScopeCacheForEntity(e.entity);
    });

    this.world.on(EntityRemovedEvent, (e: EntityRemovedEvent) => {
      this.stateChannel.trackEntityRemoval(e.entityId);
    });

    this.world.on(ComponentRemovedEvent, (e: ComponentRemovedEvent) => {
      this.stateChannel.trackComponentRemoval(e.entityId, e.componentType);
    });

    // Track entity moves (parent/slot changes) for network sync
    this.world.on(ChildAddedEvent, (e: ChildAddedEvent) => {
      // Track when an entity is moved to a new parent/slot
      // This includes both slotted (e.g., inventory) and unslotted children
      this.stateChannel.trackEntityMove(e.child.id, e.parent.id, e.slotId);
    });

    this.world.on(EntityMovedEvent, (e: EntityMovedEvent) => {
      const slotId = e.entity.parent?.getSlotForChild(e.entity) ?? null;
      this.stateChannel.trackEntityMove(e.entity.id, e.newParentId, slotId);
    });

    // Handle EntityResyncRequestEvent from clients
    this.world.on(EntityResyncRequestEvent, (e: EntityResyncRequestEvent) => {
      this.handleEntityResyncRequest(e);
    });

    this.world.on(EntityScopeTransferEvent, (e: EntityScopeTransferEvent) => {
      this.handleEntityScopeTransfer(e);
    });

    // Set up client event handling - dispatch into World's event system
    this.eventChannel.onAnyClientEvent((clientId, eventType, data, _clientTick, targetEntityId) => {
      // Only process events from ready clients
      if (!this.readyClients.has(clientId)) {
        return;
      }
      
      // Validate target entity exists (if specified)
      if (targetEntityId && !this.world.getEntities().has(targetEntityId)) {
        console.warn(`[NetworkHost] Client ${clientId} sent event to non-existent entity ${targetEntityId}`);
        return;
      }
      
      // Check if this is a registered networkable event
      const eventMetadata = EventRegistry.getByType(eventType);
      if (!eventMetadata) {
        console.warn(`[NetworkHost] Unknown event type: ${eventType}`);
        return;
      }
      
      if (!eventMetadata.networkable) {
        console.warn(`[NetworkHost] Event type ${eventType} is not networkable`);
        return;
      }
      
      try {
        // Deserialize the event using the proper builder pattern
        // The 'data' object contains all serialized fields including 'type'
        const serializedEvent: SerializedEvent = {
          type: eventType,
          ...data,
          // Override sourceEntityId with target or world root
          sourceEntityId: targetEntityId ?? this.world.getRoot().id,
        };
        
        const worldEvent = deserializeEvent(serializedEvent);
        
        // Dispatch into World's event system
        world.dispatchEvent(worldEvent);
      } catch (error) {
        console.error(`[NetworkHost] Failed to deserialize event ${eventType}:`, error);
      }
    });

    // Wire up send callbacks
    const sendToClient = (clientId: string, data: string) => {
      if (this.readyClients.has(clientId)) {
        this.transport.send(clientId, data);
      }
    };

    const broadcast = (data: string) => {
      for (const clientId of this.readyClients) {
        this.transport.send(clientId, data);
      }
    };

    this.stateChannel.setSendCallback(sendToClient);
    this.stateChannel.setBroadcastCallback(broadcast);
    this.mutatorChannel.setSendCallback(sendToClient);
    this.controlChannel.setSendCallback((clientId, data) => this.transport.send(clientId, data));
    this.eventChannel.setSendCallback(sendToClient);
    this.eventChannel.setBroadcastCallback(broadcast);

    // Set up transport handlers
    this.setupTransportHandlers();
  }

  /**
   * Set a handler for join requests. Return true to accept, false to reject.
   * This is separate from the event emitter because it needs to return a value.
   */
  setJoinRequestHandler(handler: (clientId: string, playerName: string) => boolean | Promise<boolean>): void {
    this.joinRequestHandler = handler;
  }

  /**
   * Start the network host
   */
  async start(): Promise<void> {
    await this.transport.start();
  }

  /**
   * Stop the network host
   */
  async stop(): Promise<void> {
    this.controlChannel.dispose();
    await this.transport.stop();
  }

  /**
   * Call this each game tick to process network updates
   * @param now Current time in ms
   */
  tick(now: number): void {
    this.serverTick++;
    this.mutatorChannel.setServerTick(this.serverTick);
    this.eventChannel.setServerTick(this.serverTick);

    // Send state updates at configured rate
    const syncInterval = this.stateChannel.getSyncInterval();
    if (now - this.lastSyncTime >= syncInterval) {
      this.stateChannel.sendUpdates(() => Array.from(this.readyClients));
      this.lastSyncTime = now;
    }

    // Flush any batched events
    this.eventChannel.flush();
  }

  /**
   * Get the event channel for emitting game events
   */
  // eslint-disable-next-line no-restricted-syntax
  get events(): ServerEventChannel {
    return this.eventChannel;
  }

  /**
   * Get connected client count
   */
  getClientCount(): number {
    return this.readyClients.size;
  }

  /**
   * Get list of connected client IDs
   */
  getConnectedClients(): string[] {
    return Array.from(this.readyClients);
  }

  /**
   * Track entity removal for network sync
   */
  trackEntityRemoval(entityId: string): void {
    this.stateChannel.trackEntityRemoval(entityId);
  }

  /**
   * Get current server tick
   */
  getServerTick(): number {
    return this.serverTick;
  }

  /**
   * Broadcast a message to all ready clients.
   * @param data The serialized message data to broadcast
   */
  broadcast(data: string): void {
    for (const clientId of this.readyClients) {
      this.transport.send(clientId, data);
    }
  }

  /**
   * Send a message to a specific client.
   * @param clientId The client to send to
   * @param data The serialized message data
   */
  sendTo(clientId: string, data: string): void {
    if (this.readyClients.has(clientId)) {
      this.transport.send(clientId, data);
    }
  }

  /**
   * Configure camera-based visibility filtering.
   * When enabled, entities are filtered based on their distance from each client's main entity.
   * 
   * @param config Camera viewport configuration
   */
  configureCameraVisibility(config: CameraViewportConfig): void {
    this.cameraConfig = config;
    this.visibilityFilter = SpatialVisibilityFilter.Builder.create()
      .withWorld(this.world)
      .withConfig(config)
      .build();
    this.stateChannel.setVisibilityFilter(this.visibilityFilter);
  }

  /**
   * Get the current camera configuration.
   */
  getCameraConfig(): CameraViewportConfig | null {
    return this.cameraConfig;
  }

  /**
   * Get the spatial visibility filter.
   */
  getVisibilityFilter(): SpatialVisibilityFilter | null {
    return this.visibilityFilter;
  }

  /**
   * Get the cached simulation scope for a connected client.
   */
  getClientScopeId(clientId: string): EntityId | undefined {
    return this.clientScopeIds.get(clientId);
  }

  /**
   * Refresh scope cache for a client by locating their player entity.
   */
  updateClientScopeCache(clientId: string): void {
    for (const entity of this.world.getEntities().values()) {
      const clientRef = entity.getComponent(ClientRefComponent);
      if (clientRef?.clientId === clientId) {
        this.clientScopeIds.set(clientId, entity.getNearestScope().id);
        return;
      }
    }
    this.clientScopeIds.delete(clientId);
  }

  private updateClientScopeCacheForEntity(entity: Entity): void {
    const clientRef = entity.getComponent(ClientRefComponent);
    if (clientRef && this.readyClients.has(clientRef.clientId)) {
      this.clientScopeIds.set(clientRef.clientId, entity.getNearestScope().id);
    }
  }

  private handleEntityScopeTransfer(event: EntityScopeTransferEvent): void {
    this.updateClientScopeCacheForEntity(event.entity);

    for (const clientId of this.readyClients) {
      if (!this.clientScopeIds.has(clientId)) {
        this.updateClientScopeCache(clientId);
      }
    }
  }

  /**
   * Handle an EntityResyncRequestEvent from a client.
   * Sends the full entity state back to the requesting client.
   */
  private handleEntityResyncRequest(event: EntityResyncRequestEvent): void {
    // Find which client sent this request based on sourceEntityId
    // The sourceEntityId should be the client's root entity
    const clientId = this.findClientIdBySourceEntity(event.sourceEntityId ?? '');
    
    if (!clientId || !this.readyClients.has(clientId)) {
      console.warn(`[NetworkHost] Resync request from unknown client, sourceEntityId: ${event.sourceEntityId}`);
      return;
    }

    // Send the entity to the client
    const sent = this.stateChannel.sendEntityResync(clientId, event.entityId);
    if (!sent) {
      console.warn(`[NetworkHost] Failed to resync entity ${event.entityId} to client ${clientId}`);
    }
  }

  /**
   * Find a client ID by their source entity ID.
   * Currently searches through client entities - could be optimized with a reverse lookup.
   */
  private findClientIdBySourceEntity(sourceEntityId: string): string | null {
    // For now, we'll need to find the client another way
    // The sourceEntityId might be the world root, in which case we need the event
    // to include client identification
    
    // Check if any client has this as their player entity
    // This requires the ClientRefComponent to be set up properly
    const entity = this.world.getEntities().get(sourceEntityId);
    if (!entity) {
      // Default to assuming sourceEntityId might be clientId directly (for testing)
      if (this.readyClients.has(sourceEntityId)) {
        return sourceEntityId;
      }
      return null;
    }

    // Look for ClientRefComponent to identify the client
    const clientRefComponent = entity.components.get('ClientRefComponent') as { clientId: string } | undefined;
    if (clientRefComponent?.clientId) {
      return clientRefComponent.clientId;
    }

    return null;
  }

  /**
   * Dispatch a lifecycle event to both World (for systems) and ClassEventEmitter (for app code).
   * This enables systems to subscribe to lifecycle events via eventTypes.
   */
  private _dispatchLifecycleEvent<T extends BaseEvent>(event: T): void {
    // Dispatch to World for system-based handling
    this.world.dispatchEvent(event);
    
    // Also emit via ClassEventEmitter for app-level observers
    this.emitInstance(event.constructor as EventClass<T>, event);
  }

  setupTransportHandlers(): void {
    const handlers: TransportEventHandlers = {
      onConnect: (clientId) => {
        this._dispatchLifecycleEvent(new ClientConnectEvent(clientId));
      },
      onDisconnect: (clientId, reason) => {
        this.handleClientDisconnect(clientId, reason);
      },
      onMessage: (clientId, data) => {
        this.handleMessage(clientId, data);
      },
      onError: (clientId, error) => {
        this._dispatchLifecycleEvent(new HostErrorEvent(error, clientId));
      },
    };

    this.transport.setHandlers(handlers);
  }

  handleClientDisconnect(clientId: string, reason?: string): void {
    const wasReady = this.readyClients.has(clientId);
    this.readyClients.delete(clientId);
    this.clientNames.delete(clientId);
    this.clientScopeIds.delete(clientId);
    this.controlChannel.stopHeartbeat(clientId);
    
    if (wasReady) {
      this._dispatchLifecycleEvent(new ClientDisconnectEvent(clientId, reason));
    }
  }

  handleMessage(clientId: string, data: string): void {
    try {
      const envelope: MessageEnvelope<AnyPayload> = JSON.parse(data);

      switch (envelope.channel) {
        case ChannelType.CONTROL:
          this.controlChannel.handleMessage(clientId, envelope as MessageEnvelope<ControlPayload>);
          break;
        case ChannelType.MUTATOR:
          if (this.readyClients.has(clientId)) {
            this.mutatorChannel.handleMessage(clientId, envelope as MessageEnvelope<MutatorPayload>);
          }
          break;
        case ChannelType.EVENT:
          // Handle client→server events
          if (this.readyClients.has(clientId)) {
            this.eventChannel.handleMessage(clientId, envelope as MessageEnvelope<EventPayload>);
          }
          break;
        // STATE is server->client only
      }
    } catch (error) {
      console.error(`[NetworkHost] Error handling message from ${clientId}:`, error);
      this._dispatchLifecycleEvent(new HostErrorEvent(error instanceof Error ? error : new Error(String(error)), clientId));
    }
  }

  /**
   * Builder for NetworkHost
   */
  static Builder = class {
    port?: number;
    httpServer?: HttpServer;
    world: World | null = null;
    syncRate = 20;
    heartbeatInterval = 5000;
    clientTimeout = 15000;
    environment: 'development' | 'production' = 'production';
    cameraConfig: CameraViewportConfig | null = null;

    static create(): InstanceType<typeof NetworkHost.Builder> {
      return new NetworkHost.Builder();
    }

    /**
     * Set the port for a standalone WebSocket server.
     * Cannot be used with withHttpServer.
     */
    withPort(port: number): this {
      this.port = port;
      return this;
    }

    /**
     * Attach to an existing HTTP server (e.g., Express).
     * This is the preferred approach when serving static files on the same port.
     */
    withHttpServer(server: HttpServer): this {
      this.httpServer = server;
      return this;
    }

    withWorld(world: World): this {
      this.world = world;
      return this;
    }

    withSyncRate(hz: number): this {
      this.syncRate = hz;
      return this;
    }

    withHeartbeat(intervalMs: number): this {
      this.heartbeatInterval = intervalMs;
      return this;
    }

    withClientTimeout(timeoutMs: number): this {
      this.clientTimeout = timeoutMs;
      return this;
    }

    withEnvironment(env: 'development' | 'production'): this {
      this.environment = env;
      return this;
    }

    /**
     * Enable camera-based visibility filtering.
     * Entities are filtered based on distance from each client's main entity.
     * 
     * @param config Camera viewport configuration
     */
    withCameraVisibility(config: CameraViewportConfig): this {
      this.cameraConfig = config;
      return this;
    }

    build(): NetworkHost {
      if (!this.world) {
        throw new Error('World is required for NetworkHost');
      }

      if (!this.httpServer && !this.port) {
        throw new Error('Either httpServer or port must be specified for NetworkHost');
      }

      const transportBuilder = WebSocketServerTransport.Builder.create();
      
      if (this.httpServer) {
        transportBuilder.withHttpServer(this.httpServer);
      } else {
        transportBuilder.withPort(this.port!);
      }

      const transport = transportBuilder.build();

      const host = new NetworkHost(
        transport,
        this.world,
        {
          port: this.port ?? 0,
          syncRate: this.syncRate,
          heartbeatInterval: this.heartbeatInterval,
          clientTimeout: this.clientTimeout,
          environment: this.environment,
        }
      );

      // Configure camera visibility if specified
      if (this.cameraConfig) {
        host.configureCameraVisibility(this.cameraConfig);
      }

      return host;
    }
  };
}
