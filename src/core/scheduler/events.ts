/**
 * Scheduler-related events.
 * 
 * These events enable cross-thread coordination for coroutine management.
 */

import { BaseEvent, GameEvent, EventBuilder } from '../../utils/EventTypes';
import { Field } from '../../serialization/fields';
import { CoroutineId } from './CoroutineHandle';

/**
 * Event dispatched to cancel a running coroutine.
 * 
 * This event enables cross-thread cancellation - a handle in one thread
 * can cancel a coroutine running in another thread by dispatching this event.
 * 
 * Not networkable - coroutine management is local to server/client.
 * 
 * @example
 * ```typescript
 * // Direct dispatch for cross-thread cancellation
 * world.dispatchEvent(new CoroutineCancelledEvent(coroutineId));
 * 
 * // Or via handle (which dispatches this event internally)
 * handle.cancel();
 * ```
 */
@GameEvent({ networkable: false, immediate: true })
export class CoroutineCancelledEvent extends BaseEvent {
  @Field() readonly coroutineId: CoroutineId;

  constructor(coroutineId: CoroutineId, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.coroutineId = coroutineId;
  }

  static Builder = class implements EventBuilder<CoroutineCancelledEvent> {
    _coroutineId: CoroutineId = '';
    _sourceEntityId?: string;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withCoroutineId(data.coroutineId as CoroutineId)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withCoroutineId(id: CoroutineId) { this._coroutineId = id; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    
    build() { 
      return new CoroutineCancelledEvent(this._coroutineId, this._sourceEntityId); 
    }
  };
}

/**
 * Event dispatched when a coroutine completes (naturally or via cancellation).
 * 
 * Systems can subscribe to this to perform cleanup or trigger follow-up actions.
 * 
 * Not networkable - coroutine management is local to server/client.
 */
@GameEvent({ networkable: false, immediate: true })
export class CoroutineCompletedEvent extends BaseEvent {
  @Field() readonly coroutineId: CoroutineId;
  
  /** Whether the coroutine was cancelled (vs completed naturally) */
  @Field() readonly wasCancelled: boolean;

  constructor(coroutineId: CoroutineId, wasCancelled: boolean, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.coroutineId = coroutineId;
    this.wasCancelled = wasCancelled;
  }

  static Builder = class implements EventBuilder<CoroutineCompletedEvent> {
    _coroutineId: CoroutineId = '';
    _wasCancelled = false;
    _sourceEntityId?: string;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withCoroutineId(data.coroutineId as CoroutineId)
        .withWasCancelled(data.wasCancelled as boolean)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withCoroutineId(id: CoroutineId) { this._coroutineId = id; return this; }
    withWasCancelled(cancelled: boolean) { this._wasCancelled = cancelled; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    
    build() { 
      return new CoroutineCompletedEvent(
        this._coroutineId, 
        this._wasCancelled, 
        this._sourceEntityId
      ); 
    }
  };
}

