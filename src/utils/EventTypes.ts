import 'reflect-metadata';
import { EntityId } from './EntityId';
import { Field, FieldMetadata, FIELDS_METADATA_KEY } from '../serialization/fields';

// Re-export Field as EventField for backwards compatibility in documentation
export { Field, Field as EventField };

// ============================================
// Event Class Types
// ============================================

/**
 * Constructor type for event classes
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventClass<T extends BaseEvent = BaseEvent> = new (...args: any[]) => T;

/**
 * Builder interface for networkable events (mirrors component builders)
 */
export interface EventBuilder<T extends BaseEvent> {
  build(): T;
}

/**
 * Builder class type with static factory methods
 */
export interface EventBuilderClass<T extends BaseEvent> {
  new(): EventBuilder<T>;
  create(): EventBuilder<T>;
  fromData(data: Record<string, unknown>): EventBuilder<T>;
}

/**
 * Metadata stored for each registered event type
 */
export interface EventMetadata {
  /** The event class constructor */
  eventClass: EventClass;
  
  /** Type name derived from class name */
  eventType: string;
  
  /** Whether this event can be serialized for network transmission */
  networkable: boolean;
  
  /** Whether this event should be dispatched immediately (inline) rather than queued */
  immediate: boolean;
  
  /** Builder class for networkable events */
  builderClass?: EventBuilderClass<BaseEvent>;
  
  /** Field metadata for networkable events */
  fields?: FieldMetadata[];
}

// ============================================
// Event Registry
// ============================================

/**
 * Registry for all game event types.
 * Events must be registered via @GameEvent() decorator to be used in systems.
 */
export class EventRegistry {
  private static events = new Map<EventClass, EventMetadata>();
  private static eventsByType = new Map<string, EventMetadata>();

  /**
   * Register an event class
   */
  static register(
    eventClass: EventClass, 
    networkable: boolean,
    immediate: boolean,
    builderClass?: EventBuilderClass<BaseEvent>,
    fields?: FieldMetadata[]
  ): void {
    const eventType = eventClass.name;
    
    const metadata: EventMetadata = {
      eventClass,
      eventType,
      networkable,
      immediate,
      builderClass,
      fields,
    };
    
    this.events.set(eventClass, metadata);
    this.eventsByType.set(eventType, metadata);
  }
  
  /**
   * Check if an event should be dispatched immediately
   */
  static isImmediate(eventClass: EventClass): boolean {
    return this.events.get(eventClass)?.immediate ?? false;
  }

  /**
   * Get metadata for an event class
   */
  static getMetadata(eventClass: EventClass): EventMetadata | undefined {
    return this.events.get(eventClass);
  }

  /**
   * Get metadata by type name (for deserialization)
   */
  static getByType(type: string): EventMetadata | undefined {
    return this.eventsByType.get(type);
  }

  /**
   * Check if an event class is registered
   */
  static isRegistered(eventClass: EventClass): boolean {
    return this.events.has(eventClass);
  }

  /**
   * Check if an event class is networkable
   */
  static isNetworkable(eventClass: EventClass): boolean {
    return this.events.get(eventClass)?.networkable ?? false;
  }

  /**
   * Get the event type name for a class
   */
  static getEventType(eventClass: EventClass): string {
    return this.events.get(eventClass)?.eventType ?? eventClass.name;
  }

  /**
   * Get all registered event classes
   */
  static getAllEventClasses(): EventClass[] {
    return Array.from(this.events.keys());
  }

  /**
   * Get all networkable event classes
   */
  static getNetworkableEventClasses(): EventClass[] {
    return Array.from(this.events.values())
      .filter(m => m.networkable)
      .map(m => m.eventClass);
  }

  /**
   * Get the builder class for a registered event (type-safe).
   * Returns undefined if the event is not registered or has no builder.
   */
  static getBuilderClass<T extends BaseEvent>(
    eventClass: EventClass<T>
  ): EventBuilderClass<T> | undefined {
    const metadata = this.events.get(eventClass);
    return metadata?.builderClass as EventBuilderClass<T> | undefined;
  }

  /**
   * Clear registry (for testing)
   */
  static clear(): void {
    this.events.clear();
    this.eventsByType.clear();
  }
}

// ============================================
// @GameEvent Decorator
// ============================================

export interface GameEventOptions {
  /** Whether this event can be sent over the network (default: false) */
  networkable?: boolean;
  /** Whether this event should be dispatched immediately (inline) rather than queued for next tick (default: false) */
  immediate?: boolean;
}

/**
 * Decorator to register a class as a game event type.
 * 
 * For local-only events:
 * ```typescript
 * @GameEvent()
 * export class CollisionEvent extends BaseEvent {
 *   constructor(public entityA: EntityId, public entityB: EntityId) { 
 *     super(); 
 *   }
 * }
 * ```
 * 
 * For immediate events (lifecycle events that dispatch inline):
 * ```typescript
 * @GameEvent({ immediate: true })
 * export class ClientJoinEvent extends BaseEvent {
 *   @Field() clientId: string;
 *   // ...
 * }
 * ```
 * 
 * For networkable events (requires @Field and Builder):
 * ```typescript
 * @GameEvent({ networkable: true })
 * export class SpawnTurfEvent extends BaseEvent {
 *   @Field() x: number;
 *   @Field() y: number;
 *   
 *   constructor(x: number, y: number, sourceEntityId?: EntityId) {
 *     super(sourceEntityId, false);
 *     this.x = x;
 *     this.y = y;
 *   }
 *   
 *   static Builder = class implements EventBuilder<SpawnTurfEvent> {
 *     _x = 0;
 *     _y = 0;
 *     _sourceEntityId?: EntityId;
 *     
 *     static create() { return new this(); }
 *     static fromData(data: Record<string, unknown>) {
 *       return this.create()
 *         .withX(data.x as number)
 *         .withY(data.y as number)
 *         .withSourceEntityId(data.sourceEntityId as EntityId);
 *     }
 *     
 *     withX(x: number) { this._x = x; return this; }
 *     withY(y: number) { this._y = y; return this; }
 *     withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }
 *     build() { return new SpawnTurfEvent(this._x, this._y, this._sourceEntityId); }
 *   };
 * }
 * ```
 */
export function GameEvent(options?: GameEventOptions): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    const eventType = target.name;
    const networkable = options?.networkable ?? false;
    const immediate = options?.immediate ?? false;
    
    if (networkable) {
      // Validate Builder class exists for networkable events
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builderClass = (target as any).Builder;
      if (!builderClass) {
        throw new Error(
          `@GameEvent({ networkable: true }) on ${eventType} requires a static Builder class. ` +
          `Example: static Builder = class implements EventBuilder<${eventType}> { ... }`
        );
      }
      
      // Validate Builder.create exists
      if (typeof builderClass.create !== 'function') {
        throw new Error(
          `${eventType}.Builder must have a static create() method.`
        );
      }
      
      // Validate Builder.fromData exists
      if (typeof builderClass.fromData !== 'function') {
        throw new Error(
          `${eventType}.Builder must have a static fromData(data) method.`
        );
      }
      
      // Get field metadata collected by @Field decorators
      const fields: FieldMetadata[] = 
        Reflect.getMetadata(FIELDS_METADATA_KEY, target.prototype) || [];
      
      EventRegistry.register(
        target as unknown as EventClass,
        networkable,
        immediate,
        builderClass,
        fields
      );
    } else {
      // Local-only event, no builder/fields needed
      EventRegistry.register(
        target as unknown as EventClass,
        networkable,
        immediate
      );
    }
    
    return target;
  };
}

// ============================================
// Event Serialization
// ============================================

/**
 * Serialized event format for network transmission
 */
export interface SerializedEvent {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

/**
 * Serialize an event for network transmission.
 * Only works for events registered with networkable: true.
 * 
 * @throws Error if event is not networkable
 */
export function serializeEvent(event: BaseEvent): SerializedEvent {
  const eventClass = event.constructor as EventClass;
  const metadata = EventRegistry.getMetadata(eventClass);
  
  if (!metadata) {
    throw new Error(`Event ${eventClass.name} is not registered. Add @GameEvent() decorator.`);
  }
  
  if (!metadata.networkable) {
    throw new Error(`Event ${eventClass.name} is not networkable. Use @GameEvent({ networkable: true }).`);
  }
  
  if (!metadata.fields) {
    throw new Error(`Event ${eventClass.name} has no fields registered. Add @Field() decorators.`);
  }
  
  const serialized: SerializedEvent = {
    type: metadata.eventType,
  };
  
  // Serialize each field
  for (const field of metadata.fields) {
    if (field.options?.skip) continue;
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let value = (event as any)[field.fieldName];
    
    // Apply custom serializer if present
    const serializer = field.options?.serializer;
    if (serializer && value !== undefined) {
      value = serializer.serialize(value);
    }
    
    serialized[field.fieldName] = value;
  }
  
  // Always include base event properties
  serialized.sourceEntityId = event.sourceEntityId;
  serialized.bubbles = event.bubbles;
  
  return serialized;
}

/**
 * Deserialize an event from network data.
 * 
 * @throws Error if event type is unknown or not networkable
 */
export function deserializeEvent(data: SerializedEvent): BaseEvent {
  const metadata = EventRegistry.getByType(data.type);
  
  if (!metadata) {
    throw new Error(`Unknown event type: ${data.type}`);
  }
  
  if (!metadata.networkable || !metadata.builderClass || !metadata.fields) {
    throw new Error(`Event ${data.type} is not networkable.`);
  }
  
  // Deserialize fields
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const deserializedData: Record<string, any> = {};
  
  for (const field of metadata.fields) {
    if (field.options?.skip) continue;
    
    let value = data[field.fieldName];
    
    // Apply custom deserializer if present
    const serializer = field.options?.serializer;
    if (serializer && value !== undefined) {
      value = serializer.deserialize(value);
    }
    
    deserializedData[field.fieldName] = value;
  }
  
  // Include base event properties
  deserializedData.sourceEntityId = data.sourceEntityId;
  deserializedData.bubbles = data.bubbles;
  
  // Use builder to construct event
  return metadata.builderClass.fromData(deserializedData).build();
}

/**
 * Check if an event can be serialized for network transmission
 */
export function canSerializeEvent(event: BaseEvent): boolean {
  const eventClass = event.constructor as EventClass;
  return EventRegistry.isNetworkable(eventClass);
}

// ============================================
// Base Event Class
// ============================================

/**
 * Abstract base class for all game events.
 * Events are identified by their class, not a type string.
 */
export abstract class BaseEvent {
  /** The ID of the entity that generated the event (optional) */
  sourceEntityId?: EntityId;
  
  /** Whether the event should bubble up to parent entities */
  bubbles: boolean;
  
  /** Whether event propagation has been stopped */
  propagationStopped = false;
  
  /** Timestamp when the event was created */
  readonly timestamp: number;
  
  /** Replacement event (set via replaceWith) */
  private _replacement?: BaseEvent;
  
  /** Whether this event has been consumed by a handler */
  private _consumed = false;

  constructor(sourceEntityId?: EntityId, bubbles = true) {
    this.sourceEntityId = sourceEntityId;
    this.bubbles = bubbles;
    this.timestamp = Date.now();
  }

  /** Stop event propagation to parent entities */
  stopPropagation(): void {
    this.propagationStopped = true;
  }
  
  /**
   * Replace this event with another event.
   * The replacement event will be dispatched immediately (inline) to systems
   * subscribed to its type, and this event will stop propagating.
   * 
   * Use this for event transformation (e.g., KeyInputEvent → MoveUpEvent).
   * 
   * @param event The replacement event to dispatch
   */
  replaceWith(event: BaseEvent): void {
    this._replacement = event;
    this.stopPropagation();
  }
  
  /** Get the replacement event if one was set */
  get replacement(): BaseEvent | undefined {
    return this._replacement;
  }
  
  /** Check if this event has been replaced */
  get wasReplaced(): boolean {
    return this._replacement !== undefined;
  }
  
  /** 
   * Mark this event as consumed - subsequent handlers should skip it.
   * Used for click handling where multiple systems might handle the same event.
   */
  consume(): void {
    this._consumed = true;
  }
  
  /** Check if this event has been consumed by a handler */
  get consumed(): boolean {
    return this._consumed;
  }
}
