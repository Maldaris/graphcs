import { EventRegistry } from '../../utils/EventTypes';

// Re-export event classes for convenience
export {
  ClientConnectEvent,
  ClientDisconnectEvent,
  ClientJoinRequestEvent,
  ClientJoinEvent,
  GameActionEvent,
  HostErrorEvent,
  ConnectEvent,
  DisconnectEvent,
  JoinAcceptedEvent,
  JoinRejectedEvent,
  WorldStateEvent,
  OperationBatchEvent,
  MutatorResponseEvent,
  GameEventReceived,
  ClientErrorEvent,
} from './events';

/**
 * Type-safe event listener
 */
export type EventListener<T> = (event: T) => void;

/**
 * Generic class type for emitter - any class constructor
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EmittableClass<T = unknown> = new (...args: any[]) => T;

/**
 * Class-based EventEmitter implementation.
 * Uses class references instead of string keys for full type safety.
 * 
 * This is used by NetworkHost and NetworkClient for lifecycle events,
 * and can also handle custom message classes.
 * 
 * @example
 * ```typescript
 * class MyEmitter extends ClassEventEmitter {}
 * 
 * const emitter = new MyEmitter();
 * 
 * // Listen with class reference - callback is fully typed
 * emitter.on(ClientJoinEvent, (event) => {
 *   console.log(event.clientId, event.playerName);
 * });
 * 
 * // Emit with class reference
 * emitter.emit(ClientJoinEvent, 'client-1', 'Alice');
 * ```
 */
export class ClassEventEmitter {
  private listeners = new Map<EmittableClass, Set<EventListener<unknown>>>();

  /**
   * Add an event listener using the class reference
   */
  on<T>(eventClass: EmittableClass<T>, listener: EventListener<T>): this {
    if (!this.listeners.has(eventClass)) {
      this.listeners.set(eventClass, new Set());
    }
    this.listeners.get(eventClass)!.add(listener as EventListener<unknown>);
    return this;
  }

  /**
   * Add a one-time event listener
   */
  once<T>(eventClass: EmittableClass<T>, listener: EventListener<T>): this {
    const wrapper: EventListener<T> = (e) => {
      this.off(eventClass, wrapper);
      listener(e);
    };
    return this.on(eventClass, wrapper);
  }

  /**
   * Remove an event listener
   */
  off<T>(eventClass: EmittableClass<T>, listener: EventListener<T>): this {
    const listeners = this.listeners.get(eventClass);
    if (listeners) {
      listeners.delete(listener as EventListener<unknown>);
    }
    return this;
  }

  /**
   * Remove all listeners for a class, or all listeners if none specified
   */
  removeAllListeners(eventClass?: EmittableClass): this {
    if (eventClass !== undefined) {
      this.listeners.delete(eventClass);
    } else {
      this.listeners.clear();
    }
    return this;
  }

  /**
   * Emit an event by constructing it with the provided arguments
   */
  emit<T>(eventClass: EmittableClass<T>, ...args: ConstructorParameters<EmittableClass<T>>): boolean {
    const listeners = this.listeners.get(eventClass);
    if (!listeners || listeners.size === 0) {
      return false;
    }
    
    // Construct the event instance
    const event = new eventClass(...args);
    
    for (const listener of listeners) {
      try {
        listener(event);
      } catch (error) {
        const eventName = this.getClassName(eventClass);
        console.error(`Error in event listener for '${eventName}':`, error);
      }
    }
    return true;
  }

  /**
   * Emit a pre-constructed instance.
   * Use this when the instance is already constructed (e.g., deserialized from network).
   * 
   * @param eventClass The class (used as the key for listeners)
   * @param event The pre-constructed instance
   */
  emitInstance<T>(eventClass: EmittableClass<T>, event: T): boolean {
    const listeners = this.listeners.get(eventClass);
    if (!listeners || listeners.size === 0) {
      return false;
    }
    
    for (const listener of listeners) {
      try {
        listener(event);
      } catch (error) {
        const eventName = this.getClassName(eventClass);
        console.error(`Error in event listener for '${eventName}':`, error);
      }
    }
    return true;
  }
  
  /**
   * Get a human-readable name for a class.
   * Tries EventRegistry first (for registered events), falls back to class name.
   */
  private getClassName(eventClass: EmittableClass): string {
    // Try EventRegistry for BaseEvent subclasses
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const registryName = EventRegistry.getEventType(eventClass as any);
    return registryName ?? eventClass.name;
  }

  /**
   * Get listener count for a class
   */
  listenerCount(eventClass: EmittableClass): number {
    return this.listeners.get(eventClass)?.size ?? 0;
  }
}
