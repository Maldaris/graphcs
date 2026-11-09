import { ChannelType, MessageEnvelope } from './types';
import { MessageRegistry } from './decorators';

/**
 * Factory for creating message envelopes with sequence tracking.
 * Each network endpoint (host or client) should have its own instance.
 */
export class MessageFactory {
  private sequence = 0;

  /**
   * Reset sequence counter (for testing)
   */
  resetSequence(): void {
    this.sequence = 0;
  }

  /**
   * Get current sequence number
   */
  getSequence(): number {
    return this.sequence;
  }

  /**
   * Wrap a message payload in an envelope.
   * The channel is derived from the message's @Message() decorator.
   * 
   * @param payload The message payload (must be a @Message decorated class instance)
   * @returns The wrapped message envelope
   * @throws Error if the message type is not registered
   * 
   * @example
   * ```typescript
   * const message = JoinRequest.Builder.create()
   *   .withPlayerName('Bob')
   *   .build(factory);
   * // Or directly:
   * const envelope = factory.wrap(new JoinRequest('Bob', 1));
   * ```
   */
  wrap<T>(payload: T): MessageEnvelope<T> {
    const channel = MessageRegistry.getChannel(payload);
    
    if (channel === undefined) {
      const typeName = payload?.constructor?.name ?? typeof payload;
      throw new Error(
        `Message type '${typeName}' is not registered. ` +
        `Did you forget to add @Message() decorator?`
      );
    }

    return this.createEnvelope(channel, payload);
  }

  /**
   * Create a message envelope for a specific channel.
   * Prefer using wrap() with @Message decorated classes instead.
   * 
   * @param channel The channel type
   * @param payload The message payload
   * @returns The wrapped message envelope
   */
  createEnvelope<T>(channel: ChannelType, payload: T): MessageEnvelope<T> {
    return {
      channel,
      sequence: this.sequence++,
      timestamp: Date.now(),
      payload,
    };
  }
}
