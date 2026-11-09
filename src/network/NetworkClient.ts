import { BaseComponent } from '../core';
import type { World } from '../core/World';
import { autoDeserializeComponent } from '../serialization';
import { ClientTransport, TransportEventHandlers, ConnectionState } from './transport/Transport';
import { WebSocketClientTransport } from './transport/WebSocketClientTransport';
import { ClientControlChannel, ClientControlCallbacks } from './channels/ControlChannel';
import { ClientEventChannel, EventHandler } from './channels/EventChannel';
import { MessageFactory } from './messages/factory';
import { MutatorRequest } from './messages/mutator';
import { ClassEventEmitter } from './events/NetworkEvents';
import { MessageRegistry, MessageClass } from './messages/decorators';
import { BaseEvent, serializeEvent, canSerializeEvent, EventRegistry, EventClass } from '../utils/EventTypes';
import {
  ConnectEvent,
  DisconnectEvent,
  JoinAcceptedEvent,
  JoinRejectedEvent,
  WorldStateEvent,
  OperationBatchEvent,
  MutatorResponseEvent,
  GameEventReceived,
  ClientErrorEvent,
} from './events/events';
import { EntityResyncRequestEvent } from './visibility/types';
import { ReplicatedWorld } from '../core/ReplicatedWorld';
import {
  ChannelType,
  MessageEnvelope,
  AnyPayload,
  StatePayload,
  MutatorPayload,
  SerializedComponent,
  ControlPayload,
  EventPayload,
} from './messages/types';
import { NetworkOperation } from './messages/operations';

/**
 * Configuration for NetworkClient
 */
export type NetworkClientConfig = {
  /** WebSocket server URL */
  url: string;
  /** Whether to automatically reconnect on disconnect */
  autoReconnect?: boolean;
  /** Delay between reconnection attempts in ms */
  reconnectDelay?: number;
  /** Maximum reconnection attempts (0 = unlimited) */
  maxReconnectAttempts?: number;
  /** Heartbeat interval in ms (0 = disabled) */
  heartbeatInterval?: number;
  /** Whether to apply mutations optimistically */
  optimisticUpdates?: boolean;
};

/**
 * Client-side network client that orchestrates all channels.
 * 
 * Uses EventEmitter pattern with class references for event handling:
 * 
 * @example
 * ```typescript
 * const client = NetworkClient.Builder.create()
 *   .withUrl('ws://localhost:3000')
 *   .build();
 * 
 * // Use event class references - fully typed callbacks
 * client.on(ConnectEvent, () => console.log('Connected!'));
 * client.on(JoinAcceptedEvent, (e) => console.log('Joined as', e.clientId));
 * client.on(WorldStateEvent, (e) => world.applyWorldState(e.entities));
 * client.on(OperationBatchEvent, (e) => world.applyOperations(e.operations));
 * 
 * await client.connect();
 * client.join('PlayerName');
 * ```
 */
export class NetworkClient extends ClassEventEmitter {
  transport: ClientTransport;
  messages: MessageFactory;
  config: NetworkClientConfig;

  // Channels
  controlChannel: ClientControlChannel;
  eventChannel: ClientEventChannel;

  // Client state
  clientId: string | null = null;
  clientTick = 0;
  connected = false;
  
  // Optional World reference for system-based event dispatch
  private _world: World | null = null;

  constructor(
    transport: ClientTransport,
    config: NetworkClientConfig
  ) {
    super();
    this.transport = transport;
    this.config = config;
    this.messages = new MessageFactory();

    // Create channels
    const controlCallbacks: ClientControlCallbacks = {
      onJoinAccepted: (clientId) => {
        this.clientId = clientId;
        this._dispatchLifecycleEvent(new JoinAcceptedEvent(clientId));
      },
      onJoinRejected: (reason) => {
        this._dispatchLifecycleEvent(new JoinRejectedEvent(reason));
      },
    };

    this.controlChannel = ClientControlChannel.Builder.create()
      .withMessageFactory(this.messages)
      .withHeartbeat(config.heartbeatInterval ?? 5000)
      .withCallbacks(controlCallbacks)
      .build();

    this.eventChannel = ClientEventChannel.Builder.create().build();

    // Wire up send callbacks
    this.controlChannel.setSendCallback((data) => this.send(data));
    this.eventChannel.setMessageFactory(this.messages);
    this.eventChannel.setSendCallback((data) => this.send(data));

    // Forward game events from EventChannel
    this.eventChannel.onAny((event) => {
      this._dispatchLifecycleEvent(new GameEventReceived(
        event.eventType,
        event.data,
        event.serverTick,
        event.sourceEntityId,
        event.targetEntityId
      ));
    });

    // Set up transport handlers
    this.setupTransportHandlers();
  }

  /**
   * Set the World reference for system-based event dispatch.
   * Call this after receiving WorldStateEvent and creating/hydrating the World.
   * Once set, lifecycle events will be dispatched to the World for system handling.
   * 
   * If the world is a ReplicatedWorld, also wires up the resync callback for
   * requesting missing entities from the server.
   * 
   * @param world The client-side World or ReplicatedWorld
   */
  setWorld(world: World): void {
    this._world = world;
    
    // Wire up resync callback for ReplicatedWorld
    if (world instanceof ReplicatedWorld) {
      world.setResyncCallback(async (entityId) => {
        // Send resync request immediately via event channel
        // Fire-and-forget - we don't await the response
        this.dispatchEvent(new EntityResyncRequestEvent(entityId, world.getRoot().id));
      });
    }
  }
  
  /**
   * Get the World reference if set
   */
  getWorld(): World | null {
    return this._world;
  }
  
  /**
   * Dispatch a lifecycle event to both World (for systems) and ClassEventEmitter (for app code).
   */
  private _dispatchLifecycleEvent<T extends BaseEvent>(event: T): void {
    // Always emit via ClassEventEmitter for app-level observers (UI, etc.)
    this.emitInstance(event.constructor as EventClass<T>, event);
    
    // Also dispatch to World if available (for systems)
    if (this._world) {
      this._world.dispatchEvent(event);
    }
  }

  /**
   * Connect to the server
   */
  async connect(): Promise<void> {
    await this.transport.start();
  }

  /**
   * Disconnect from the server
   */
  async disconnect(reason?: string): Promise<void> {
    this.controlChannel.sendLeave(reason);
    this.controlChannel.dispose();
    await this.transport.stop();
  }

  /**
   * Send join request to server
   */
  join(playerName: string): void {
    this.controlChannel.sendJoinRequest(playerName);
  }

  /**
   * Send a mutator request to the server
   */
  sendMutator(
    entityId: string,
    componentType: string,
    mutator: string,
    args: unknown[]
  ): void {
    this.clientTick++;
    const message = MutatorRequest.Builder.create()
      .withEntityId(entityId)
      .withComponentType(componentType)
      .withMutator(mutator)
      .withArgs(args)
      .withClientTick(this.clientTick)
      .send(this.messages);
    this.send(JSON.stringify(message));
  }

  /**
   * Send a networkable game event to the server (class-based, type-safe).
   * 
   * The event must be decorated with `@GameEvent({ networkable: true })` and have
   * `@EventField` decorators and a `static Builder` class.
   * 
   * @param event The event instance to send
   * @param targetEntityId Optional entity to target (defaults to world root)
   * 
   * @example
   * ```typescript
   * // Send a type-safe event
   * client.dispatchEvent(new SpawnTurfEvent(100, 200));
   * 
   * // Target a specific entity
   * client.dispatchEvent(new RemoveBoxEvent(boxId), boxId);
   * ```
   */
  dispatchEvent(event: BaseEvent, targetEntityId?: string): void {
    if (!canSerializeEvent(event)) {
      const eventClass = event.constructor;
      const typeName = EventRegistry.getEventType(eventClass as EventClass) ?? eventClass.name;
      throw new Error(
        `Cannot send event ${typeName}: must be decorated with @GameEvent({ networkable: true }) ` +
        `and have @EventField decorators and a static Builder class.`
      );
    }

    const serialized = serializeEvent(event);
    this.clientTick++;
    
    // Send serialized event data, using the type as eventType
    this.eventChannel.send(
      serialized.type,
      serialized,  // Include all serialized fields
      this.clientTick,
      targetEntityId ?? event.sourceEntityId
    );
  }

  /**
   * Send an event to the server (string-based).
   * 
   * @deprecated Use `dispatchEvent(event)` with class-based events instead.
   * 
   * @param eventType The type of event (e.g., 'spawn_box', 'remove_entity')
   * @param data Event-specific data
   * @param targetEntityId Optional entity to target (defaults to world root)
   */
  sendEvent(eventType: string, data: Record<string, unknown> = {}, targetEntityId?: string): void {
    this.clientTick++;
    this.eventChannel.send(eventType, data, this.clientTick, targetEntityId);
  }

  /**
   * Register a handler for game events (shortcut for on('event', ...))
   */
  onGameEvent(eventType: string, handler: EventHandler): void {
    this.eventChannel.on(eventType, handler);
  }

  /**
   * Remove a game event handler
   */
  offGameEvent(eventType: string, handler: EventHandler): void {
    this.eventChannel.off(eventType, handler);
  }

  /**
   * Get connection state
   */
  getConnectionState(): ConnectionState {
    return this.transport.getState();
  }

  /**
   * Get client ID assigned by server
   */
  getClientId(): string | null {
    return this.clientId;
  }

  /**
   * Get current client tick
   */
  getClientTick(): number {
    return this.clientTick;
  }

  /**
   * Check if connected and joined
   */
  isReady(): boolean {
    return this.connected && this.clientId !== null;
  }

  send(data: string): void {
    this.transport.send('server', data);
  }

  setupTransportHandlers(): void {
    const handlers: TransportEventHandlers = {
      onConnect: () => {
        this.connected = true;
        this._dispatchLifecycleEvent(new ConnectEvent());
      },
      onDisconnect: (_clientId, reason) => {
        this.connected = false;
        this.clientId = null;
        this.controlChannel.onConnectionStateChanged?.(false);
        this._dispatchLifecycleEvent(new DisconnectEvent(reason));
      },
      onMessage: (_clientId, data) => {
        this.handleMessage(data);
      },
      onError: (_clientId, error) => {
        this._dispatchLifecycleEvent(new ClientErrorEvent(error));
      },
    };

    this.transport.setHandlers(handlers);
  }

  handleMessage(data: string): void {
    try {
      const envelope: MessageEnvelope<AnyPayload> = JSON.parse(data);

      switch (envelope.channel) {
        case ChannelType.CONTROL:
          this.controlChannel.handleMessage('server', envelope as MessageEnvelope<ControlPayload>);
          break;
        case ChannelType.STATE:
          this.handleStateMessage(envelope as MessageEnvelope<StatePayload>);
          break;
        case ChannelType.MUTATOR:
          this.handleMutatorMessage(envelope as MessageEnvelope<MutatorPayload>);
          break;
        case ChannelType.EVENT:
          this.eventChannel.handleMessage('server', envelope as MessageEnvelope<EventPayload>);
          break;
      }
    } catch (error) {
      this._dispatchLifecycleEvent(new ClientErrorEvent(error instanceof Error ? error : new Error(String(error))));
    }
  }

  handleStateMessage(envelope: MessageEnvelope<StatePayload>): void {
    const payload = envelope.payload;

    switch (payload.type) {
      case 'world_state':
        this._dispatchLifecycleEvent(new WorldStateEvent(payload.entities, payload.serverTick));
        break;
      case 'operation_batch':
        this._dispatchLifecycleEvent(new OperationBatchEvent(payload.operations as NetworkOperation[], payload.serverTick));
        break;
      default:
        // Check if this is a registered custom state message
        this.handleCustomStateMessage(payload);
        break;
    }
  }

  /**
   * Handle custom state messages registered via @Message(ChannelType.STATE)
   */
  handleCustomStateMessage(payload: Record<string, unknown>): void {
    const type = payload.type as string;
    if (!type) return;

    const metadata = MessageRegistry.getByType(type);
    if (!metadata) {
      console.warn(`[NetworkClient] Unknown state message type: ${type}`);
      return;
    }

    // Deserialize using the Builder.fromData pattern
    const messageClass = metadata.messageClass as MessageClass<unknown>;
    const Builder = messageClass.Builder;
    
    if (!Builder || typeof Builder.fromData !== 'function') {
      console.warn(`[NetworkClient] Message class ${type} does not have Builder.fromData()`);
      return;
    }

    try {
      const message = Builder.fromData(payload).build();
      // Emit the deserialized message instance
      this.emitInstance(messageClass, message);
    } catch (error) {
      console.error(`[NetworkClient] Failed to deserialize state message ${type}:`, error);
    }
  }

  handleMutatorMessage(envelope: MessageEnvelope<MutatorPayload>): void {
    const payload = envelope.payload;

    if (payload.type === 'mutator_response') {
      this._dispatchLifecycleEvent(new MutatorResponseEvent(
        payload.success, 
        payload.clientTick, 
        payload.serverTick, 
        payload.reason
      ));
    }
  }

  /**
   * Builder for NetworkClient
   */
  static Builder = class {
    url = '';
    autoReconnect = false;
    reconnectDelay = 1000;
    maxReconnectAttempts = 5;
    heartbeatInterval = 5000;
    optimisticUpdates = true;

    static create(): InstanceType<typeof NetworkClient.Builder> {
      return new NetworkClient.Builder();
    }

    withUrl(url: string): this {
      this.url = url;
      return this;
    }

    withAutoReconnect(enabled: boolean): this {
      this.autoReconnect = enabled;
      return this;
    }

    withReconnectDelay(delayMs: number): this {
      this.reconnectDelay = delayMs;
      return this;
    }

    withMaxReconnectAttempts(attempts: number): this {
      this.maxReconnectAttempts = attempts;
      return this;
    }

    withHeartbeat(intervalMs: number): this {
      this.heartbeatInterval = intervalMs;
      return this;
    }

    withOptimisticUpdates(enabled: boolean): this {
      this.optimisticUpdates = enabled;
      return this;
    }

    build(): NetworkClient {
      if (!this.url) {
        throw new Error('URL is required for NetworkClient');
      }

      const transport = WebSocketClientTransport.Builder.create()
        .withUrl(this.url)
        .withAutoReconnect(this.autoReconnect)
        .withReconnectDelay(this.reconnectDelay)
        .withMaxReconnectAttempts(this.maxReconnectAttempts)
        .build();

      return new NetworkClient(
        transport,
        {
          url: this.url,
          autoReconnect: this.autoReconnect,
          reconnectDelay: this.reconnectDelay,
          maxReconnectAttempts: this.maxReconnectAttempts,
          heartbeatInterval: this.heartbeatInterval,
          optimisticUpdates: this.optimisticUpdates,
        }
      );
    }
  };
}

// Keep for backwards compatibility but mark as deprecated
export type NetworkClientCallbacks = {
  /** @deprecated Use client.on('connect', ...) */
  onConnect?: () => void;
  /** @deprecated Use client.on('disconnect', ...) */
  onDisconnect?: (reason?: string) => void;
  /** @deprecated Use client.on('join:accepted', ...) */
  onJoinAccepted?: (clientId: string) => void;
  /** @deprecated Use client.on('join:rejected', ...) */
  onJoinRejected?: (reason: string) => void;
};

/**
 * Helper to deserialize a component from wire format
 */
export function deserializeComponent(data: SerializedComponent): BaseComponent {
  return autoDeserializeComponent(data);
}
