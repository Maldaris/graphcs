import { MessageFactory } from '../messages/factory';

/**
 * Context passed to message handlers.
 * Provides access to dependencies and utilities needed for handling messages.
 */
export type HandlerContext = {
  /** Factory for creating response messages */
  messages: MessageFactory;
  /** Send data to a specific client */
  send: (clientId: string, data: string) => void;
  /** Environment for error handling */
  environment: 'development' | 'production';
};

/**
 * Result of handling a message.
 * Handlers can return void for fire-and-forget, or a result for request/response patterns.
 */
export type HandlerResult<T = void> = T | Promise<T>;

/**
 * Interface for message handlers.
 * Each message type has a corresponding handler that processes it.
 * 
 * @template TPayload The message payload type this handler processes
 * @template TResult The result type returned by the handler (default: void)
 * 
 * @example
 * ```typescript
 * class JoinRequestHandler implements IMessageHandler<JoinRequestPayload, boolean> {
 *   async handle(clientId: string, payload: JoinRequestPayload, ctx: HandlerContext): Promise<boolean> {
 *     // Validate and process join request
 *     return true; // approved
 *   }
 * }
 * ```
 */
export interface IMessageHandler<TPayload, TResult = void> {
  /**
   * Handle an incoming message.
   * 
   * @param clientId The ID of the client that sent the message
   * @param payload The message payload
   * @param context Handler context with dependencies
   * @returns Result of handling (void for fire-and-forget)
   */
  handle(clientId: string, payload: TPayload, context: HandlerContext): HandlerResult<TResult>;
}

/**
 * Constructor type for message handlers.
 * Used by the registry to instantiate handlers.
 */
export type MessageHandlerClass<TPayload, TResult = void> = {
  new (): IMessageHandler<TPayload, TResult>;
};

/**
 * Constructor type for message classes.
 * More permissive than standard (...args: unknown[]) to handle typed constructors.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyMessageClass<T = unknown> = new (...args: any[]) => T;

/**
 * Metadata stored for registered handlers
 */
export type HandlerMetadata<TPayload = unknown, TResult = unknown> = {
  /** The message type string (e.g., 'join_request') */
  messageType: string;
  /** The handler class */
  handlerClass: MessageHandlerClass<TPayload, TResult>;
  /** The message class this handler is for */
  messageClass: AnyMessageClass<TPayload>;
};

