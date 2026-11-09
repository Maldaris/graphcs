import {
  ChannelType,
  MessageEnvelope,
  EventPayload,
  GameEventPayload,
  ClientEventPayload,
} from '../messages/types';
import { MessageFactory } from '../messages/factory';
import { ServerEvent, ClientEvent } from '../messages/event';
import { ServerChannel, ClientChannel } from './Channel';

/**
 * Configuration for event channel
 */
export type EventChannelConfig = {
  /** Whether events should be queued and batched */
  batchEvents?: boolean;
  /** Max events per batch (if batching enabled) */
  maxBatchSize?: number;
};

/**
 * Handler for client-originated events
 */
export type ClientEventHandler = (
  clientId: string,
  eventType: string,
  data: Record<string, unknown>,
  clientTick: number,
  targetEntityId?: string
) => void;

/**
 * Server-side event channel for broadcasting game events.
 */
export class ServerEventChannel implements ServerChannel<EventPayload, EventPayload> {
  readonly channelType = ChannelType.EVENT;

  messages: MessageFactory;
  config: EventChannelConfig;
  serverTick = 0;
  eventQueue: GameEventPayload[] = [];
  sendCallback: ((clientId: string, data: string) => void) | null = null;
  broadcastCallback: ((data: string) => void) | null = null;
  
  /** Handlers for client-originated events */
  private clientEventHandlers = new Map<string, ClientEventHandler[]>();
  private globalClientEventHandlers: ClientEventHandler[] = [];

  constructor(messages: MessageFactory, config: EventChannelConfig = {}) {
    this.messages = messages;
    this.config = {
      batchEvents: false,
      maxBatchSize: 100,
      ...config,
    };
  }

  /**
   * Set the send callback for directed events
   */
  setSendCallback(callback: (clientId: string, data: string) => void): void {
    this.sendCallback = callback;
  }

  /**
   * Set the broadcast callback for all-client events
   */
  setBroadcastCallback(callback: (data: string) => void): void {
    this.broadcastCallback = callback;
  }

  /**
   * Update server tick
   */
  setServerTick(tick: number): void {
    this.serverTick = tick;
  }

  /**
   * Handle incoming client events
   */
  handleMessage(clientId: string, envelope: MessageEnvelope<EventPayload>): void {
    const payload = envelope.payload;
    
    if (payload.type === 'client_event') {
      this.dispatchClientEvent(clientId, payload);
    }
  }

  /**
   * Register a handler for a specific client event type
   */
  onClientEvent(eventType: string, handler: ClientEventHandler): void {
    const handlers = this.clientEventHandlers.get(eventType) ?? [];
    handlers.push(handler);
    this.clientEventHandlers.set(eventType, handlers);
  }

  /**
   * Register a handler for all client events
   */
  onAnyClientEvent(handler: ClientEventHandler): void {
    this.globalClientEventHandlers.push(handler);
  }

  /**
   * Dispatch a client event to handlers
   */
  private dispatchClientEvent(clientId: string, payload: ClientEventPayload): void {
    const { eventType, data, clientTick, targetEntityId } = payload;

    // Call type-specific handlers
    const handlers = this.clientEventHandlers.get(eventType);
    if (handlers) {
      for (const handler of handlers) {
        handler(clientId, eventType, data, clientTick, targetEntityId);
      }
    }

    // Call global handlers
    for (const handler of this.globalClientEventHandlers) {
      handler(clientId, eventType, data, clientTick, targetEntityId);
    }
  }

  canHandle(envelope: MessageEnvelope<unknown>): boolean {
    return envelope.channel === ChannelType.EVENT;
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  shouldSendTo(_clientId: string, _message: EventPayload): boolean {
    // Could be extended to filter events by relevance/proximity
    return true;
  }

  /**
   * Emit a game event to all clients
   */
  emit(
    eventType: string,
    data: Record<string, unknown>,
    sourceEntityId?: string,
    targetEntityId?: string
  ): void {
    const event: GameEventPayload = {
      type: 'game_event',
      eventType,
      sourceEntityId,
      targetEntityId,
      data,
      serverTick: this.serverTick,
    };

    if (this.config.batchEvents) {
      this.eventQueue.push(event);
      if (this.eventQueue.length >= (this.config.maxBatchSize ?? 100)) {
        this.flush();
      }
    } else {
      this.broadcastEvent(event);
    }
  }

  /**
   * Emit an event to a specific client
   */
  emitTo(
    clientId: string,
    eventType: string,
    data: Record<string, unknown>,
    sourceEntityId?: string,
    targetEntityId?: string
  ): void {
    if (!this.sendCallback) return;

    const message = ServerEvent.Builder.create()
      .withEventType(eventType)
      .withData(data)
      .withServerTick(this.serverTick)
      .withSourceEntityId(sourceEntityId)
      .withTargetEntityId(targetEntityId)
      .send(this.messages);
    this.sendCallback(clientId, JSON.stringify(message));
  }

  /**
   * Flush queued events (if batching enabled)
   */
  flush(): void {
    if (this.eventQueue.length === 0) return;

    for (const event of this.eventQueue) {
      this.broadcastEvent(event);
    }
    this.eventQueue = [];
  }

  broadcastEvent(event: GameEventPayload): void {
    if (!this.broadcastCallback) return;

    const message = ServerEvent.Builder.create()
      .withEventType(event.eventType)
      .withData(event.data)
      .withServerTick(event.serverTick)
      .withSourceEntityId(event.sourceEntityId)
      .withTargetEntityId(event.targetEntityId)
      .send(this.messages);
    this.broadcastCallback(JSON.stringify(message));
  }

  /**
   * Builder for ServerEventChannel
   */
  static Builder = class {
    messages: MessageFactory | null = null;
    batchEvents = false;
    maxBatchSize = 100;

    static create(): InstanceType<typeof ServerEventChannel.Builder> {
      return new ServerEventChannel.Builder();
    }

    withMessageFactory(messages: MessageFactory): this {
      this.messages = messages;
      return this;
    }

    withBatching(enabled: boolean, maxBatchSize = 100): this {
      this.batchEvents = enabled;
      this.maxBatchSize = maxBatchSize;
      return this;
    }

    build(): ServerEventChannel {
      if (!this.messages) {
        throw new Error('MessageFactory is required for ServerEventChannel');
      }
      return new ServerEventChannel(this.messages, {
        batchEvents: this.batchEvents,
        maxBatchSize: this.maxBatchSize,
      });
    }
  };
}

/**
 * Client-side event handler callback
 */
export type EventHandler = (event: GameEventPayload) => void;

/**
 * Client-side event channel for receiving game events and sending client events.
 */
export class ClientEventChannel implements ClientChannel<EventPayload, EventPayload> {
  readonly channelType = ChannelType.EVENT;

  handlers = new Map<string, EventHandler[]>();
  globalHandlers: EventHandler[] = [];
  messages: MessageFactory | null = null;
  sendCallback: ((data: string) => void) | null = null;

  /**
   * Set message factory for sending events
   */
  setMessageFactory(factory: MessageFactory): void {
    this.messages = factory;
  }

  /**
   * Set callback for sending messages to server
   */
  setSendCallback(callback: (data: string) => void): void {
    this.sendCallback = callback;
  }

  /**
   * Send an event to the server
   * @param eventType The type of event
   * @param data Event-specific data
   * @param clientTick Current client tick
   * @param targetEntityId Optional target entity (defaults to world root on server)
   */
  send(eventType: string, data: Record<string, unknown>, clientTick: number, targetEntityId?: string): void {
    if (!this.messages || !this.sendCallback) {
      console.warn(`[ClientEventChannel] Cannot send event: messages=${!!this.messages}, sendCallback=${!!this.sendCallback}`);
      return;
    }

    const message = ClientEvent.Builder.create()
      .withEventType(eventType)
      .withTargetEntityId(targetEntityId)
      .withData(data)
      .withClientTick(clientTick)
      .send(this.messages);
    
    this.sendCallback(JSON.stringify(message));
  }

  handleMessage(_clientId: string, envelope: MessageEnvelope<EventPayload>): void {
    const payload = envelope.payload;

    if (payload.type === 'game_event') {
      this.dispatchEvent(payload);
    }
  }

  canHandle(envelope: MessageEnvelope<unknown>): boolean {
    return envelope.channel === ChannelType.EVENT;
  }

  /**
   * Register a handler for a specific event type
   */
  on(eventType: string, handler: EventHandler): void {
    const handlers = this.handlers.get(eventType) ?? [];
    handlers.push(handler);
    this.handlers.set(eventType, handlers);
  }

  /**
   * Remove a handler for a specific event type
   */
  off(eventType: string, handler: EventHandler): void {
    const handlers = this.handlers.get(eventType);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index !== -1) {
        handlers.splice(index, 1);
      }
    }
  }

  /**
   * Register a handler for all events
   */
  onAny(handler: EventHandler): void {
    this.globalHandlers.push(handler);
  }

  /**
   * Remove a global handler
   */
  offAny(handler: EventHandler): void {
    const index = this.globalHandlers.indexOf(handler);
    if (index !== -1) {
      this.globalHandlers.splice(index, 1);
    }
  }

  dispatchEvent(event: GameEventPayload): void {
    // Call type-specific handlers
    const handlers = this.handlers.get(event.eventType);
    if (handlers) {
      for (const handler of handlers) {
        handler(event);
      }
    }

    // Call global handlers
    for (const handler of this.globalHandlers) {
      handler(event);
    }
  }

  /**
   * Builder for ClientEventChannel
   */
  static Builder = class {
    static create(): InstanceType<typeof ClientEventChannel.Builder> {
      return new ClientEventChannel.Builder();
    }

    build(): ClientEventChannel {
      return new ClientEventChannel();
    }
  };
}

