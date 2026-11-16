/**
 * CoroutineRunner - Generator-based coroutine execution.
 * 
 * Manages coroutines that can pause and resume across ticks,
 * with event-based cancellation for cross-thread support.
 */

import type { Coroutine, YieldInstruction, CoroutineContext } from './YieldInstruction';
import type { CoroutineId, CoroutineHandle } from './CoroutineHandle';
import { CoroutineCancelledEvent, CoroutineCompletedEvent } from './events';
import type { BaseEvent } from '../../utils/EventTypes';
import type { EntityId } from '../../utils/EntityId';
import type { BaseComponent } from '../Component';

/**
 * The component class an entity-owned coroutine transforms. An entity holds at most one coroutine per slot.
 */
export type CoroutineSlot = { readonly name: string; readonly prototype: BaseComponent };

type SlotKey = { readonly owner: EntityId; readonly slot: CoroutineSlot };

/**
 * Internal state for an active coroutine.
 */
type ActiveCoroutine = {
  readonly id: CoroutineId;
  readonly generator: Coroutine;
  currentYield: YieldInstruction | null;
  resumeAtMs?: number;
  ticksRemaining?: number;
  cancelled: boolean;
  slot?: SlotKey;
};

/**
 * Function type for dispatching events (provided by World/Scheduler).
 */
export type EventDispatcher = (event: BaseEvent) => void;

/**
 * Runner for generator-based coroutines.
 * 
 * Coroutines yield `YieldInstruction` values to pause execution.
 * The runner resumes them when their yield conditions are met.
 * 
 * Cancellation is event-based, enabling cross-thread coordination:
 * - `CoroutineHandle.cancel()` dispatches a `CoroutineCancelledEvent`
 * - The runner listens for these events via `handleCancellation()`
 * - This allows handles to work across thread boundaries
 * 
 * @example
 * ```typescript
 * const runner = new CoroutineRunner(
 *   () => world.runtime,
 *   (event) => world.dispatchEvent(event)
 * );
 * 
 * function* myCoroutine(): Coroutine {
 *   console.log('Start');
 *   yield waitMs(1000);
 *   console.log('After 1 second');
 * }
 * 
 * const handle = runner.start(myCoroutine());
 * 
 * // Later, cancel it
 * handle.cancel();
 * ```
 */
export class CoroutineRunner {
  private coroutines: Map<CoroutineId, ActiveCoroutine> = new Map();
  private slots: Map<EntityId, Map<CoroutineSlot, CoroutineId>> = new Map();
  private nextCoroutineId = 0;

  /**
   * Create a new CoroutineRunner.
   * 
   * @param getRuntimeMs - Function that returns current world runtime in ms
   * @param dispatchEvent - Function to dispatch events (for cross-thread cancellation)
   * @param emitCompletionEvents - Whether to emit CoroutineCompletedEvent on completion
   */
  constructor(
    private readonly getRuntimeMs: () => number,
    private readonly dispatchEvent: EventDispatcher,
    private readonly emitCompletionEvents: boolean = false
  ) {}

  /**
   * Start a coroutine and return a handle for cancellation.
   * 
   * The coroutine runs immediately until its first yield, then
   * resumes on subsequent ticks when the yield condition is met.
   * 
   * @param coroutine - Generator function to run
   * @param context - Initial coroutine context with executor and runtime
   * @returns Handle for cancellation and status queries
   */
  start(coroutine: Coroutine, context: CoroutineContext): CoroutineHandle {
    return this.launch(coroutine, context, undefined);
  }

  /**
   * Start a coroutine owned by `owner` in `slot`, cancelling the one already there.
   * Owned coroutines are cancelled by `cancelFor` and `cancelAllFor`.
   */
  startFor(owner: EntityId, slot: CoroutineSlot, coroutine: Coroutine, context: CoroutineContext): CoroutineHandle {
    this.cancelFor(owner, slot);
    return this.launch(coroutine, context, { owner, slot });
  }

  /** Cancel `owner`'s coroutine in `slot`. Returns true if one was running. */
  cancelFor(owner: EntityId, slot: CoroutineSlot): boolean {
    const id = this.slots.get(owner)?.get(slot);
    return id !== undefined && this.cancelNow(id);
  }

  /** Cancel every coroutine `owner` holds. Returns how many were running. */
  cancelAllFor(owner: EntityId): number {
    const owned = this.slots.get(owner);
    if (!owned) return 0;
    let cancelled = 0;
    for (const id of [...owned.values()]) {
      if (this.cancelNow(id)) cancelled++;
    }
    return cancelled;
  }

  private launch(coroutine: Coroutine, context: CoroutineContext, slot: SlotKey | undefined): CoroutineHandle {
    const id = this.generateId();
    const active: ActiveCoroutine = {
      id,
      generator: coroutine,
      currentYield: null,
      cancelled: false,
      slot,
    };

    this.coroutines.set(id, active);
    if (slot) this.claimSlot(slot, id);

    // Run until first yield, passing initial context
    this.advanceCoroutine(active, context);

    // If generator completed immediately, remove it
    if (active.currentYield === null && this.coroutines.get(id) === active) {
      this.remove(active);
      if (this.emitCompletionEvents) {
        this.dispatchEvent(new CoroutineCompletedEvent(id, false));
      }
    }

    // Create handle with event-based cancellation
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    return {
      id,
      cancel() {
        self.dispatchEvent(new CoroutineCancelledEvent(id));
      },
      get isRunning() {
        const c = self.coroutines.get(id);
        return c !== undefined && !c.cancelled;
      },
    };
  }

  /**
   * Handle a cancellation request (from CoroutineCancelledEvent).
   * 
   * This is called by the Scheduler/World when it receives
   * a CoroutineCancelledEvent, enabling cross-thread cancellation.
   * 
   * @param coroutineId - ID of the coroutine to cancel
   * @returns true if coroutine was found and marked for cancellation
   */
  handleCancellation(coroutineId: CoroutineId): boolean {
    const active = this.coroutines.get(coroutineId);
    if (active && !active.cancelled) {
      active.cancelled = true;
      return true;
    }
    return false;
  }

  /**
   * Cancel synchronously: the coroutine never resumes and its slot is free for a replacement this tick.
   * Its `finally` blocks run when the next tick removes it.
   */
  private cancelNow(coroutineId: CoroutineId): boolean {
    const active = this.coroutines.get(coroutineId);
    if (!active || active.cancelled) return false;
    active.cancelled = true;
    this.releaseSlot(active);
    return true;
  }

  private claimSlot(key: SlotKey, id: CoroutineId): void {
    let owned = this.slots.get(key.owner);
    if (!owned) {
      owned = new Map();
      this.slots.set(key.owner, owned);
    }
    owned.set(key.slot, id);
  }

  private releaseSlot(active: ActiveCoroutine): void {
    const key = active.slot;
    if (!key) return;
    const owned = this.slots.get(key.owner);
    if (owned?.get(key.slot) !== active.id) return;
    owned.delete(key.slot);
    if (owned.size === 0) this.slots.delete(key.owner);
  }

  private remove(active: ActiveCoroutine): void {
    this.releaseSlot(active);
    if (this.coroutines.get(active.id) === active) this.coroutines.delete(active.id);
  }

  /**
   * Resume ready coroutines and clean up cancelled/completed ones.
   * 
   * Called each tick by the Scheduler with the current context.
   * 
   * @param context - Current tick's coroutine context with fresh executor
   */
  tick(context: CoroutineContext): void {
    // Decrement tick counters for waitTicks yields
    for (const active of this.coroutines.values()) {
      if (active.currentYield?.type === 'waitTicks' && active.ticksRemaining !== undefined) {
        active.ticksRemaining--;
      }
    }

    // Process coroutines; ones started during this pass first run next tick
    const toRemove: ActiveCoroutine[] = [];

    for (const active of [...this.coroutines.values()]) {
      // Handle cancellation
      if (active.cancelled) {
        this.cleanupCoroutine(active, true);
        toRemove.push(active);
        continue;
      }

      // Check if ready to resume
      if (this.isReady(active)) {
        this.advanceCoroutine(active, context);

        // If generator completed, mark for removal
        if (active.currentYield === null) {
          toRemove.push(active);
          if (this.emitCompletionEvents) {
            this.dispatchEvent(new CoroutineCompletedEvent(active.id, false));
          }
        }
      }
    }

    // Remove completed/cancelled coroutines
    for (const active of toRemove) {
      this.remove(active);
    }
  }

  /**
   * Get the number of active coroutines.
   */
  // eslint-disable-next-line no-restricted-syntax
  get activeCount(): number {
    return this.coroutines.size;
  }

  /**
   * Check if a coroutine is still running.
   */
  isRunning(coroutineId: CoroutineId): boolean {
    const c = this.coroutines.get(coroutineId);
    return c !== undefined && !c.cancelled;
  }

  /**
   * Cancel all running coroutines.
   */
  cancelAll(): void {
    for (const active of this.coroutines.values()) {
      if (!active.cancelled) {
        active.cancelled = true;
        this.cleanupCoroutine(active, true);
      }
    }
    this.coroutines.clear();
    this.slots.clear();
  }

  /**
   * Advance a coroutine to its next yield or completion.
   * 
   * @param active - The coroutine to advance
   * @param context - Current context to pass to the generator
   */
  private advanceCoroutine(active: ActiveCoroutine, context: CoroutineContext): void {
    try {
      const result = active.generator.next(context);
      if (result.done) {
        active.currentYield = null;
      } else {
        active.currentYield = result.value;
        this.initializeYield(active);
      }
    } catch (error) {
      console.error(`[CoroutineRunner] Coroutine ${active.id} threw:`, error);
      active.currentYield = null;
    }
  }

  /**
   * Check if a coroutine's yield condition is satisfied.
   */
  private isReady(active: ActiveCoroutine): boolean {
    const yi = active.currentYield;
    if (!yi) return false;

    switch (yi.type) {
      case 'nextTick':
        return true;
      case 'waitMs':
        return this.getRuntimeMs() >= (active.resumeAtMs ?? 0);
      case 'waitTicks':
        return (active.ticksRemaining ?? 0) <= 0;
      case 'waitUntil':
        try {
          return yi.condition();
        } catch (error) {
          console.error(`[CoroutineRunner] Condition check failed for ${active.id}:`, error);
          return true; // Resume on error to avoid hanging
        }
    }
  }

  /**
   * Initialize timing state for a yield instruction.
   */
  private initializeYield(active: ActiveCoroutine): void {
    const yi = active.currentYield;
    if (!yi) return;

    switch (yi.type) {
      case 'waitMs':
        active.resumeAtMs = this.getRuntimeMs() + yi.ms;
        break;
      case 'waitTicks':
        active.ticksRemaining = yi.ticks;
        break;
    }
  }

  /**
   * Clean up a coroutine (call generator.return for finally blocks).
   */
  private cleanupCoroutine(active: ActiveCoroutine, wasCancelled: boolean): void {
    try {
      active.generator.return();
    } catch (error) {
      console.error(`[CoroutineRunner] Cleanup failed for ${active.id}:`, error);
    }

    if (this.emitCompletionEvents) {
      this.dispatchEvent(new CoroutineCompletedEvent(active.id, wasCancelled));
    }
  }

  /**
   * Generate a unique coroutine ID.
   */
  private generateId(): CoroutineId {
    return `coroutine_${this.nextCoroutineId++}`;
  }
}

