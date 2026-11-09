import 'reflect-metadata';
import { MessageHandlerRegistry } from './registry';
import { MessageHandlerClass, AnyMessageClass } from './types';

/**
 * Decorator to register a message handler for a message class.
 * Links the handler to the message type derived from the message class.
 * 
 * Can be applied to:
 * 1. The message class (with handler class as argument)
 * 2. The handler class (with message class as argument)
 * 
 * @example
 * ```typescript
 * // Option 1: Decorate message class with handler
 * @Message(ChannelType.CONTROL)
 * @MessageHandler(JoinRequestHandler)
 * class JoinRequest {
 *   @MessageField()
 *   readonly type = 'join_request' as const;
 *   // ...
 * }
 * 
 * // Option 2: Decorate handler class with message
 * @HandlerFor(JoinRequest)
 * class JoinRequestHandler implements IMessageHandler<JoinRequest> {
 *   handle(clientId: string, payload: JoinRequest, ctx: HandlerContext) {
 *     // ...
 *   }
 * }
 * ```
 */
export function MessageHandler<TPayload>(
  handlerClass: MessageHandlerClass<TPayload>
): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    // target is the message class
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const messageType = (target as any).prototype.type ?? target.name;
    
    MessageHandlerRegistry.register(
      messageType,
      target as unknown as AnyMessageClass<TPayload>,
      handlerClass
    );

    return target;
  };
}

/**
 * Alternative decorator: apply to handler class, specify message class.
 * 
 * @example
 * ```typescript
 * @HandlerFor(JoinRequest)
 * class JoinRequestHandler implements IMessageHandler<JoinRequest> {
 *   handle(clientId: string, payload: JoinRequest, ctx: HandlerContext) {
 *     // ...
 *   }
 * }
 * ```
 */
export function HandlerFor<TPayload>(
  messageClass: AnyMessageClass<TPayload>
): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    // target is the handler class
    // Get message type from the message class
    const messageType = getMessageType(messageClass);
    
    MessageHandlerRegistry.register(
      messageType,
      messageClass,
      target as unknown as MessageHandlerClass<TPayload>
    );

    return target;
  };
}

/**
 * Get the message type string from a message class.
 * Uses a well-known mapping for built-in message types, or falls back to class name.
 */
function getMessageType(messageClass: AnyMessageClass): string {
  // Well-known message type mappings (class name -> wire type)
  const knownTypes: Record<string, string> = {
    'JoinRequest': 'join_request',
    'JoinResponse': 'join_response',
    'Leave': 'leave',
    'Heartbeat': 'heartbeat',
    'HeartbeatAck': 'heartbeat_ack',
    'WorldState': 'world_state',
    'EntityUpdate': 'entity_update',
    'EntityRemoved': 'entity_removed',
    'MutatorRequest': 'mutator_request',
    'MutatorResponse': 'mutator_response',
    'ServerEvent': 'game_event',
  };

  // Check well-known types first
  if (messageClass.name in knownTypes) {
    return knownTypes[messageClass.name];
  }
  
  // Try static messageType property
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ('messageType' in messageClass && typeof (messageClass as any).messageType === 'string') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (messageClass as any).messageType;
  }
  
  // Fall back to class name (for custom messages)
  return messageClass.name;
}

