import 'reflect-metadata';
import { ChannelType } from './types';

// Metadata keys
const MESSAGE_CHANNEL_KEY = Symbol('message:channel');
const MESSAGE_FIELDS_KEY = Symbol('message:fields');

/**
 * Metadata for a message field
 */
export type MessageFieldMetadata = {
  propertyKey: string;
  /** Optional custom serializer for complex types */
  serializer?: {
    serialize: (value: unknown) => unknown;
    deserialize: (value: unknown) => unknown;
  };
};

/**
 * Metadata for a registered message type
 */
export type MessageMetadata = {
  type: string;
  channel: ChannelType;
  messageClass: MessageClass<unknown>;
  fields: MessageFieldMetadata[];
};

/**
 * Interface for message builder classes
 */
export interface MessageBuilder<T> {
  build(): T;
}

/**
 * Interface for message builder class constructors
 */
export interface MessageBuilderClass<T> {
  create(): MessageBuilder<T>;
  fromData?(data: Record<string, unknown>): MessageBuilder<T>;
}

/**
 * Interface for message classes
 */
export interface MessageClass<T> {
  new (...args: unknown[]): T;
  readonly messageType?: string;
  Builder?: MessageBuilderClass<T>;
}

/**
 * Registry for message types
 */
export class MessageRegistry {
  private static messagesByType = new Map<string, MessageMetadata>();
  private static messagesByClass = new Map<MessageClass<unknown>, MessageMetadata>();

  /**
   * Register a message type
   */
  static register(
    messageClass: MessageClass<unknown>,
    channel: ChannelType,
    fields: MessageFieldMetadata[]
  ): void {
    const type = messageClass.messageType ?? messageClass.name;
    
    const metadata: MessageMetadata = {
      type,
      channel,
      messageClass,
      fields,
    };

    this.messagesByType.set(type, metadata);
    this.messagesByClass.set(messageClass, metadata);
  }

  /**
   * Get metadata by message type string
   */
  static getByType(type: string): MessageMetadata | undefined {
    return this.messagesByType.get(type);
  }

  /**
   * Get metadata by message class
   */
  static getByClass(messageClass: MessageClass<unknown>): MessageMetadata | undefined {
    return this.messagesByClass.get(messageClass);
  }

  /**
   * Get channel for a message instance
   */
  static getChannel(message: unknown): ChannelType | undefined {
    if (!message || typeof message !== 'object') return undefined;
    const metadata = this.messagesByClass.get(message.constructor as MessageClass<unknown>);
    return metadata?.channel;
  }

  /**
   * Get message type string for a message instance
   */
  static getMessageType(message: unknown): string | undefined {
    if (!message || typeof message !== 'object') return undefined;
    const metadata = this.messagesByClass.get(message.constructor as MessageClass<unknown>);
    return metadata?.type;
  }

  /**
   * Check if a message type is registered
   */
  static isRegistered(type: string): boolean {
    return this.messagesByType.has(type);
  }

  /**
   * Get all registered message types
   */
  static getAllTypes(): string[] {
    return Array.from(this.messagesByType.keys());
  }

  /**
   * Clear registry (for testing)
   */
  static clear(): void {
    this.messagesByType.clear();
    this.messagesByClass.clear();
  }
}

/**
 * Options for @Message() decorator
 */
export type MessageOptions = {
  /** Override the message type (defaults to class name) */
  type?: string;
};

/**
 * Decorator to mark a class as a network message.
 * 
 * @example
 * ```typescript
 * @Message(ChannelType.CONTROL)
 * class JoinRequest {
 *   @MessageField()
 *   playerName: string;
 *   
 *   @MessageField()
 *   protocolVersion: number;
 *   
 *   static Builder = class {
 *     // ...
 *   };
 * }
 * ```
 */
export function Message(channel: ChannelType, options?: MessageOptions): ClassDecorator {
  return function <T extends Function>(target: T): T {
    // Get field metadata collected by @MessageField decorators
    const fields: MessageFieldMetadata[] = 
      Reflect.getMetadata(MESSAGE_FIELDS_KEY, target.prototype) || [];

    // Register the message
    MessageRegistry.register(
      target as unknown as MessageClass<unknown>,
      channel,
      fields
    );

    return target;
  };
}

/**
 * Options for @MessageField() decorator
 */
export type MessageFieldOptions = {
  /** Custom serializer for the field */
  serializer?: {
    serialize: (value: unknown) => unknown;
    deserialize: (value: unknown) => unknown;
  };
};

/**
 * Decorator to mark a property as a message field for serialization.
 * 
 * @example
 * ```typescript
 * @Message(ChannelType.CONTROL)
 * class JoinRequest {
 *   @MessageField()
 *   playerName: string;
 *   
 *   @MessageField({ serializer: DateSerializer })
 *   timestamp: Date;
 * }
 * ```
 */
export function MessageField(options?: MessageFieldOptions): PropertyDecorator {
  return function (target: object, propertyKey: string | symbol): void {
    // Get existing fields or create new array
    const existingFields: MessageFieldMetadata[] = 
      Reflect.getMetadata(MESSAGE_FIELDS_KEY, target) || [];

    // Add this field
    existingFields.push({
      propertyKey: propertyKey as string,
      serializer: options?.serializer,
    });

    // Store updated fields
    Reflect.defineMetadata(MESSAGE_FIELDS_KEY, existingFields, target);
  };
}

