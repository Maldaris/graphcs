import { ChannelType, MessageEnvelope } from '../messages/types';

/**
 * Base interface for network channels.
 * Channels handle specific types of messages with their own semantics.
 */
export interface Channel<TInbound = unknown, TOutbound = unknown> {
  /** Channel type identifier */
  readonly channelType: ChannelType;

  /**
   * Handle an incoming message
   * @param clientId The client that sent the message
   * @param envelope The message envelope
   */
  handleMessage(clientId: string, envelope: MessageEnvelope<TInbound>): void;

  /**
   * Check if this channel handles a given message type
   */
  canHandle(envelope: MessageEnvelope<unknown>): boolean;
}

/**
 * Server-side channel with broadcast capabilities
 */
export interface ServerChannel<TInbound = unknown, TOutbound = unknown> 
  extends Channel<TInbound, TOutbound> {
  /**
   * Determine if a message should be sent to a specific client
   * @param clientId The potential recipient
   * @param message The message to potentially send
   * @returns true if the client should receive this message
   */
  shouldSendTo(clientId: string, message: TOutbound): boolean;
}

/**
 * Client-side channel
 */
export interface ClientChannel<TInbound = unknown, TOutbound = unknown>
  extends Channel<TInbound, TOutbound> {
  /**
   * Called when connection state changes
   */
  onConnectionStateChanged?(connected: boolean): void;
}

