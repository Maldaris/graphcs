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
    const id = this.generateId();
    const active: ActiveCoroutine = {
      id,
      generator: coroutine,
      currentYield: null,
      cancelled: false,
    };

    this.coroutines.set(id, active);

    // Run until first yield, passing initial context
    this.advanceCoroutine(active, context);

    // If generator completed immediately, remove it
    if (active.currentYield === null) {
      this.coroutines.delete(id);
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

    // Process coroutines
    const toRemove: CoroutineId[] = [];

    for (const [id, active] of this.coroutines) {
      // Handle cancellation
      if (active.cancelled) {
        this.cleanupCoroutine(active, true);
        toRemove.push(id);
        continue;
      }

      // Check if ready to resume
      if (this.isReady(active)) {
        this.advanceCoroutine(active, context);

        // If generator completed, mark for removal
        if (active.currentYield === null) {
          toRemove.push(id);
          if (this.emitCompletionEvents) {
            this.dispatchEvent(new CoroutineCompletedEvent(id, false));
          }
        }
      }
    }

    // Remove completed/cancelled coroutines
    for (const id of toRemove) {
      this.coroutines.delete(id);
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

