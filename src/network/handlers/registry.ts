import { HandlerMetadata, MessageHandlerClass, IMessageHandler, HandlerContext, AnyMessageClass } from './types';

/**
 * Registry for message handlers.
 * Stores handlers by message type and provides lookup/instantiation.
 * 
 * @example
 * ```typescript
 * // Register a handler
 * MessageHandlerRegistry.register('join_request', JoinRequest, JoinRequestHandler);
 * 
 * // Get and use a handler
 * const handler = MessageHandlerRegistry.createHandler('join_request');
 * if (handler) {
 *   await handler.handle(clientId, payload, context);
 * }
 * ```
 */
export class MessageHandlerRegistry {
  private static handlersByType = new Map<string, HandlerMetadata>();
  private static handlerInstances = new Map<string, IMessageHandler<unknown, unknown>>();

  /**
   * Register a handler for a message type.
   * 
   * @param messageType The message type string (e.g., 'join_request')
   * @param messageClass The message class
   * @param handlerClass The handler class
   */
  static register<TPayload, TResult = void>(
    messageType: string,
    messageClass: AnyMessageClass<TPayload>,
    handlerClass: MessageHandlerClass<TPayload, TResult>
  ): void {
    this.handlersByType.set(messageType, {
      messageType,
      messageClass,
      handlerClass: handlerClass as MessageHandlerClass<unknown, unknown>,
    });
  }

  /**
   * Get handler metadata by message type.
   */
  static getMetadata(messageType: string): HandlerMetadata | undefined {
    return this.handlersByType.get(messageType);
  }

  /**
   * Check if a handler is registered for a message type.
   */
  static hasHandler(messageType: string): boolean {
    return this.handlersByType.has(messageType);
  }

  /**
   * Create a handler instance for a message type.
   * Instances are cached for reuse.
   * 
   * @param messageType The message type string
   * @returns The handler instance, or undefined if not registered
   */
  static getHandler<TPayload, TResult = void>(
    messageType: string
  ): IMessageHandler<TPayload, TResult> | undefined {
    // Check cache first
    let handler = this.handlerInstances.get(messageType);
    if (handler) {
      return handler as IMessageHandler<TPayload, TResult>;
    }

    // Create new instance
    const metadata = this.handlersByType.get(messageType);
    if (!metadata) {
      return undefined;
    }

    handler = new metadata.handlerClass();
    this.handlerInstances.set(messageType, handler);
    return handler as IMessageHandler<TPayload, TResult>;
  }

  /**
   * Dispatch a message to its registered handler.
   * 
   * @param messageType The message type string
   * @param clientId The client ID
   * @param payload The message payload
   * @param context The handler context
   * @returns The handler result, or undefined if no handler registered
   */
  static async dispatch<TPayload, TResult = void>(
    messageType: string,
    clientId: string,
    payload: TPayload,
    context: HandlerContext
  ): Promise<TResult | undefined> {
    const handler = this.getHandler<TPayload, TResult>(messageType);
    if (!handler) {
      return undefined;
    }
    return handler.handle(clientId, payload, context);
  }

  /**
   * Get all registered message types.
   */
  static getRegisteredTypes(): string[] {
    return Array.from(this.handlersByType.keys());
  }

  /**
   * Clear all registrations (for testing).
   */
  static clear(): void {
    this.handlersByType.clear();
    this.handlerInstances.clear();
  }
}

