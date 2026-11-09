import { Entity } from './Entity';
import { ISystem } from './System';
import { BaseEvent, EventClass } from '../utils/EventTypes';
import { EntityId } from '../utils/EntityId';
import { OperationExecutor } from './SystemOperation';

/**
 * Handles event queuing, propagation, and dispatching to systems.
 * Uses class-based event types for type safety.
 */
export class EventDispatcher {
  /** Queue of pending events to process */
  private _eventQueue: BaseEvent[] = [];
  
  /** Map of event classes to interested systems */
  private _systemSubscriptions: Map<EventClass, ISystem[]> = new Map();
  
  /** Systems that receive all events */
  private _catchAllSystems: ISystem[] = [];
  
  /** Map of entity IDs to entity references */
  private _entityLookup: ReadonlyMap<EntityId, Entity>;
  
  /** Reference to the root entity for tree searching */
  private _rootEntity: Entity;
  
  /**
   * Create a new event dispatcher
   * @param entityLookup A reference to the entity lookup map
   * @param rootEntity The root entity of the World
   */
  constructor(entityLookup: ReadonlyMap<EntityId, Entity>, rootEntity: Entity) {
    this._entityLookup = entityLookup;
    this._rootEntity = rootEntity;
  }
  
  /**
   * Enqueue an event for processing
   * @param event The event to enqueue
   */
  enqueue(event: BaseEvent): void {
    this._eventQueue.push(event);
  }
  
  /**
   * Insert a system into a sorted array by priority (binary search insertion).
   * Lower priority number = higher priority = earlier in array.
   */
  private insertSorted(systems: ISystem[], system: ISystem): void {
    // Binary search for insertion point
    let low = 0;
    let high = systems.length;
    
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (systems[mid].priority < system.priority) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    
    systems.splice(low, 0, system);
  }

  /**
   * Merge two sorted system arrays, removing duplicates.
   * Uses a merge algorithm that preserves priority order.
   */
  private mergeSortedSystems(a: ISystem[], b: ISystem[]): ISystem[] {
    if (a.length === 0) return [...b];
    if (b.length === 0) return [...a];
    
    const result: ISystem[] = [];
    const seen = new Set<string>();
    let i = 0, j = 0;
    
    while (i < a.length && j < b.length) {
      const sysA = a[i];
      const sysB = b[j];
      
      // Pick lower priority (earlier execution)
      if (sysA.priority <= sysB.priority) {
        if (!seen.has(sysA.id)) {
          result.push(sysA);
          seen.add(sysA.id);
        }
        i++;
      } else {
        if (!seen.has(sysB.id)) {
          result.push(sysB);
          seen.add(sysB.id);
        }
        j++;
      }
    }
    
    // Add remaining from a
    while (i < a.length) {
      if (!seen.has(a[i].id)) {
        result.push(a[i]);
        seen.add(a[i].id);
      }
      i++;
    }
    
    // Add remaining from b
    while (j < b.length) {
      if (!seen.has(b[j].id)) {
        result.push(b[j]);
        seen.add(b[j].id);
      }
      j++;
    }
    
    return result;
  }

  /**
   * Register a system's interest in specific event classes.
   * Systems are inserted in priority order for O(1) dispatch-time ordering.
   * @param system The system to register
   */
  registerSystem(system: ISystem): void {
    const eventClasses = system.eventTypes;
    
    for (const eventClass of eventClasses) {
      // '*' or similar catch-all patterns
      if (eventClass === '*') {
        if (!this._catchAllSystems.includes(system)) {
          this.insertSorted(this._catchAllSystems, system);
        }
        continue;
      }
      
      // Event class subscription
      const eventClassRef = eventClass as EventClass;
      if (!this._systemSubscriptions.has(eventClassRef)) {
        this._systemSubscriptions.set(eventClassRef, []);
      }
      const systems = this._systemSubscriptions.get(eventClassRef)!;
      if (!systems.includes(system)) {
        this.insertSorted(systems, system);
      }
    }
  }
  
  /**
   * Unregister a system from all event subscriptions
   * @param systemId The ID of the system to unregister
   */
  unregisterSystem(systemId: string): void {
    // Remove from specific subscriptions
    for (const [eventClass, systems] of this._systemSubscriptions.entries()) {
      this._systemSubscriptions.set(
        eventClass,
        systems.filter(system => system.id !== systemId)
      );
    }
    
    // Remove from catch-all
    this._catchAllSystems = this._catchAllSystems.filter(
      system => system.id !== systemId
    );
  }
  
  /**
   * Process all queued events
   * @param operationExecutor The operation executor for systems to queue operations
   */
  async processEvents(operationExecutor: OperationExecutor): Promise<void> {
    // Drain the queue so events enqueued during handling (e.g. TurfChangedEvent
    // after PlaceEntityEvent) are processed in the same tick.
    while (this._eventQueue.length > 0) {
      const events = [...this._eventQueue];
      this._eventQueue = [];

      for (const event of events) {
        await this.dispatchEvent(event, operationExecutor);
      }
    }
  }
  
  /**
   * Dispatch an event immediately (inline) without queueing.
   * Used for lifecycle events and other events marked with immediate: true.
   * 
   * @param event The event to dispatch immediately
   * @param operationExecutor The operation executor for systems to queue operations
   */
  async dispatchImmediate(event: BaseEvent, operationExecutor: OperationExecutor): Promise<void> {
    await this.dispatchEvent(event, operationExecutor);
  }
  
  /**
   * Dispatch an event to relevant systems.
   * 
   * Systems are processed sequentially (by priority) to allow event transformation.
   * If a system calls event.replaceWith(newEvent), the replacement is dispatched
   * immediately (recursively) and this event stops propagating.
   * 
   * @param event The event to dispatch
   * @param operationExecutor The operation executor for systems to queue operations
   */
  private async dispatchEvent(event: BaseEvent, operationExecutor: OperationExecutor): Promise<void> {
    // Handle bubbling if source entity specified
    if (event.bubbles && event.sourceEntityId) {
      const sourceEntity = this._entityLookup.get(event.sourceEntityId);
      if (sourceEntity) {
        await this._bubbleEvent(event, sourceEntity);
      }
    }
    
    // Get systems interested in this event class (already sorted by priority)
    const eventClass = event.constructor as EventClass;
    const interestedSystems = this._systemSubscriptions.get(eventClass) || [];
    
    // Merge with catch-all systems (both arrays are pre-sorted by priority)
    const allSystems = this.mergeSortedSystems(interestedSystems, this._catchAllSystems);
    
    // Process systems sequentially to allow event transformation
    for (const system of allSystems) {
      await system.handleEvent(event, operationExecutor);
      
      // Check if event was replaced - dispatch replacement immediately (inline)
      if (event.replacement) {
        await this.dispatchEvent(event.replacement, operationExecutor);
        return; // Original event is fully consumed
      }
      
      // Check if propagation was stopped
      if (event.propagationStopped) {
        break;
      }
    }
  }
  
  /**
   * Bubble an event up through the entity hierarchy
   * @param event The event
   * @param entity The current entity in the bubble chain
   */
  private async _bubbleEvent(event: BaseEvent, entity: Entity): Promise<void> {
    // Continue bubbling if not stopped
    if (!event.propagationStopped && entity.parent) {
      await this._bubbleEvent(event, entity.parent);
    }
  }
  
  /**
   * Clear all pending events from the queue.
   * Used when resetting world state (e.g., map transitions).
   */
  clear(): void {
    this._eventQueue = [];
  }
}
