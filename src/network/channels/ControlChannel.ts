import {
  ChannelType,
  MessageEnvelope,
  ControlPayload,
  JoinRequestPayload,
  HeartbeatPayload,
  LeavePayload,
  PROTOCOL_VERSION,
} from '../messages/types';
import { MessageFactory } from '../messages/factory';
import { JoinRequest, JoinResponse, Leave, Heartbeat, HeartbeatAck } from '../messages/control';
import { ServerChannel, ClientChannel } from './Channel';
import { MessageHandlerRegistry } from '../handlers/registry';
import { ControlHandlerContext } from '../handlers/control/types';
// Import handlers to register them
import '../handlers/control';

/**
 * Configuration for control channel
 */
export type ControlChannelConfig = {
  /** Heartbeat interval in ms (0 = disabled) */
  heartbeatInterval?: number;
  /** Timeout for client response before considering disconnected */
  clientTimeout?: number;
  /** Environment for error handling */
  environment?: 'development' | 'production';
};

/**
 * Callbacks for control channel events
 */
export type ControlChannelCallbacks = {
  /** Called when a client requests to join. Return true to approve, false to reject. */
  onJoinRequest?: (clientId: string, playerName: string) => boolean | Promise<boolean>;
  /** Called AFTER join is approved and response is sent. Use this to send world state. */
  onJoinApproved?: (clientId: string, playerName: string) => void;
  /** Called when a client leaves */
  onLeave?: (clientId: string, reason?: string) => void;
  /** Called when heartbeat is received (returns RTT in ms) */
  onHeartbeat?: (clientId: string, rtt: number) => void;
};

/**
 * Server-side control channel for connection management.
 */
export class ServerControlChannel implements ServerChannel<ControlPayload, ControlPayload> {
  readonly channelType = ChannelType.CONTROL;

  messages: MessageFactory;
  config: ControlChannelConfig;
  callbacks: ControlChannelCallbacks;
  sendCallback: ((clientId: string, data: string) => void) | null = null;
  heartbeatTimers = new Map<string, ReturnType<typeof setInterval>>();
  lastHeartbeat = new Map<string, number>();

  constructor(
    messages: MessageFactory,
    config: ControlChannelConfig = {},
    callbacks: ControlChannelCallbacks = {}
  ) {
    this.messages = messages;
    this.config = {
      heartbeatInterval: 5000,
      clientTimeout: 15000,
      ...config,
    };
    this.callbacks = callbacks;
  }

  /**
   * Set the send callback for responses
   */
  setSendCallback(callback: (clientId: string, data: string) => void): void {
    this.sendCallback = callback;
  }

  async handleMessage(clientId: string, envelope: MessageEnvelope<ControlPayload>): Promise<void> {
    const payload = envelope.payload;
    const context = this.createHandlerContext();

    // Dispatch to registered handler
    const handled = await MessageHandlerRegistry.dispatch(
      payload.type,
      clientId,
      payload,
      context
    );

    // Log if no handler found (development only)
    if (handled === undefined && this.config.environment === 'development') {
      console.warn(`[ControlChannel] No handler registered for message type: ${payload.type}`);
    }
  }

  /**
   * Create handler context from channel state
   */
  private createHandlerContext(): ControlHandlerContext {
    return {
      messages: this.messages,
      send: (clientId: string, data: string) => this.sendCallback?.(clientId, data),
      environment: this.config.environment ?? 'production',
      onJoinRequest: this.callbacks.onJoinRequest,
      onJoinApproved: this.callbacks.onJoinApproved,
      onLeave: this.callbacks.onLeave,
      onHeartbeat: this.callbacks.onHeartbeat,
      updateHeartbeatTime: (clientId: string, time: number) => this.lastHeartbeat.set(clientId, time),
      startHeartbeat: (clientId: string) => this.startHeartbeat(clientId),
      stopHeartbeat: (clientId: string) => this.stopHeartbeat(clientId),
      protocolVersion: PROTOCOL_VERSION,
    };
  }

  canHandle(envelope: MessageEnvelope<unknown>): boolean {
    return envelope.channel === ChannelType.CONTROL;
  }

  shouldSendTo(_clientId: string, _message: ControlPayload): boolean {
    return true;
  }

  /**
   * Start heartbeat monitoring for a client
   */
  startHeartbeat(clientId: string): void {
    if (this.config.heartbeatInterval === 0) return;

    this.lastHeartbeat.set(clientId, Date.now());

    // Check for timeout periodically
    const timer = setInterval(() => {
      const last = this.lastHeartbeat.get(clientId) ?? 0;
      if (Date.now() - last > (this.config.clientTimeout ?? 15000)) {
        this.callbacks.onLeave?.(clientId, 'Heartbeat timeout');
        this.stopHeartbeat(clientId);
      }
    }, this.config.heartbeatInterval);

    this.heartbeatTimers.set(clientId, timer);
  }

  /**
   * Stop heartbeat monitoring for a client
   */
  stopHeartbeat(clientId: string): void {
    const timer = this.heartbeatTimers.get(clientId);
    if (timer) {
      clearInterval(timer);
      this.heartbeatTimers.delete(clientId);
    }
    this.lastHeartbeat.delete(clientId);
  }

  /**
   * Clean up all heartbeat timers
   */
  dispose(): void {
    for (const timer of this.heartbeatTimers.values()) {
      clearInterval(timer);
    }
    this.heartbeatTimers.clear();
    this.lastHeartbeat.clear();
  }

  // NOTE: Handler methods (handleJoinRequest, handleHeartbeat, handleLeave) 
  // have been moved to handler classes in handlers/control/

  sendJoinResponse(
    clientId: string,
    success: boolean,
    assignedClientId?: string,
    reason?: string
  ): void {
    if (!this.sendCallback) return;

    const message = JoinResponse.Builder.create()
      .withSuccess(success)
      .withClientId(assignedClientId)
      .withReason(reason)
      .send(this.messages);
    this.sendCallback(clientId, JSON.stringify(message));
  }

  /**
   * Builder for ServerControlChannel
   */
  static Builder = class {
    messages: MessageFactory | null = null;
    heartbeatInterval = 5000;
    clientTimeout = 15000;
    callbacks: ControlChannelCallbacks = {};

    static create(): InstanceType<typeof ServerControlChannel.Builder> {
      return new ServerControlChannel.Builder();
    }

    withMessageFactory(messages: MessageFactory): this {
      this.messages = messages;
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

    withCallbacks(callbacks: ControlChannelCallbacks): this {
      this.callbacks = callbacks;
      return this;
    }

    build(): ServerControlChannel {
      if (!this.messages) {
        throw new Error('MessageFactory is required for ServerControlChannel');
      }
      return new ServerControlChannel(this.messages, {
        heartbeatInterval: this.heartbeatInterval,
        clientTimeout: this.clientTimeout,
      }, this.callbacks);
    }
  };
}

/**
 * Client-side control channel callbacks
 */
export type ClientControlCallbacks = {
  /** Called when join is accepted */
  onJoinAccepted?: (clientId: string) => void;
  /** Called when join is rejected */
  onJoinRejected?: (reason: string) => void;
  /** Called when heartbeat ack received (provides RTT) */
  onHeartbeatAck?: (rtt: number) => void;
};

/**
 * Client-side control channel for connection management.
 */
export class ClientControlChannel implements ClientChannel<ControlPayload, ControlPayload> {
  readonly channelType = ChannelType.CONTROL;

  messages: MessageFactory;
  config: ControlChannelConfig;
  callbacks: ClientControlCallbacks;
  sendCallback: ((data: string) => void) | null = null;
  heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  clientId: string | null = null;

  constructor(
    messages: MessageFactory,
    config: ControlChannelConfig = {},
    callbacks: ClientControlCallbacks = {}
  ) {
    this.messages = messages;
    this.config = {
      heartbeatInterval: 5000,
      ...config,
    };
    this.callbacks = callbacks;
  }

  /**
   * Set the send callback
   */
  setSendCallback(callback: (data: string) => void): void {
    this.sendCallback = callback;
  }

  /**
   * Get assigned client ID
   */
  getClientId(): string | null {
    return this.clientId;
  }

  handleMessage(_clientId: string, envelope: MessageEnvelope<ControlPayload>): void {
    const payload = envelope.payload;

    switch (payload.type) {
      case 'join_response':
        if (payload.success && payload.clientId) {
          this.clientId = payload.clientId;
          this.callbacks.onJoinAccepted?.(payload.clientId);
          this.startHeartbeat();
        } else {
          this.callbacks.onJoinRejected?.(payload.reason ?? 'Unknown error');
        }
        break;
      case 'heartbeat_ack':
        const rtt = Date.now() - payload.clientTime;
        this.callbacks.onHeartbeatAck?.(rtt);
        break;
    }
  }

  canHandle(envelope: MessageEnvelope<unknown>): boolean {
    return envelope.channel === ChannelType.CONTROL;
  }

  onConnectionStateChanged(connected: boolean): void {
    if (!connected) {
      this.stopHeartbeat();
      this.clientId = null;
    }
  }

  /**
   * Send join request to server
   */
  sendJoinRequest(playerName: string): void {
    if (!this.sendCallback) return;

    const message = JoinRequest.Builder.create()
      .withPlayerName(playerName)
      .send(this.messages);
    this.sendCallback(JSON.stringify(message));
  }

  /**
   * Send leave notification to server
   */
  sendLeave(reason?: string): void {
    if (!this.sendCallback) return;

    const message = Leave.Builder.create()
      .withReason(reason)
      .send(this.messages);
    this.sendCallback(JSON.stringify(message));
    this.stopHeartbeat();
  }

  startHeartbeat(): void {
    if (this.config.heartbeatInterval === 0) return;

    this.heartbeatTimer = setInterval(() => {
      this.sendHeartbeat();
    }, this.config.heartbeatInterval);
  }

  stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  sendHeartbeat(): void {
    if (!this.sendCallback) return;

    const message = Heartbeat.Builder.create()
      .withClientTime(Date.now())
      .send(this.messages);
    this.sendCallback(JSON.stringify(message));
  }

  /**
   * Clean up
   */
  dispose(): void {
    this.stopHeartbeat();
  }

  /**
   * Builder for ClientControlChannel
   */
  static Builder = class {
    messages: MessageFactory | null = null;
    heartbeatInterval = 5000;
    callbacks: ClientControlCallbacks = {};

    static create(): InstanceType<typeof ClientControlChannel.Builder> {
      return new ClientControlChannel.Builder();
    }

    withMessageFactory(messages: MessageFactory): this {
      this.messages = messages;
      return this;
    }

    withHeartbeat(intervalMs: number): this {
      this.heartbeatInterval = intervalMs;
      return this;
    }

    withCallbacks(callbacks: ClientControlCallbacks): this {
      this.callbacks = callbacks;
      return this;
    }

    build(): ClientControlChannel {
      if (!this.messages) {
        throw new Error('MessageFactory is required for ClientControlChannel');
      }
      return new ClientControlChannel(this.messages, {
        heartbeatInterval: this.heartbeatInterval,
      }, this.callbacks);
    }
  };
}

