/**
 * Scheduler - Unified facade for task and coroutine scheduling.
 * 
 * Provides both callback-based scheduling (one-shot tasks) and
 * generator-based coroutines (multi-step sequences).
 */

import { TaskScheduler, TaskId } from './TaskScheduler';
import { CoroutineRunner, EventDispatcher, type CoroutineSlot } from './CoroutineRunner';
import { CoroutineCancelledEvent } from './events';
import type { Coroutine, CoroutineContext } from './YieldInstruction';
import type { CoroutineHandle, CoroutineId } from './CoroutineHandle';
import type { BaseEvent } from '../../utils/EventTypes';
import type { EntityId } from '../../utils/EntityId';

/**
 * Configuration for the Scheduler.
 */
export type SchedulerConfig = {
  /**
   * Whether to emit CoroutineCompletedEvent when coroutines finish.
   * Useful for debugging or when systems need to react to completion.
   * @default false
   */
  emitCompletionEvents?: boolean;
};

/**
 * Unified scheduler for callbacks and coroutines.
 * 
 * This is the main interface for scheduling operations across ticks.
 * It combines:
 * - **TaskScheduler**: One-shot callbacks at future times
 * - **CoroutineRunner**: Multi-step generator-based sequences
 * 
 * Coroutine cancellation is event-based, enabling cross-thread coordination.
 * When a `CoroutineCancelledEvent` is dispatched, it should be forwarded
 * to this scheduler via `handleEvent()`.
 * 
 * @example
 * ```typescript
 * // Create scheduler (typically done by World)
 * const scheduler = new Scheduler(
 *   () => this._runtime,
 *   (event) => this.dispatchEvent(event)
 * );
 * 
 * // One-shot callback
 * scheduler.scheduleAfterMs(5000, () => spawnBoss());
 * 
 * // Multi-step coroutine
 * const handle = scheduler.startCoroutine(myCutscene());
 * 
 * // Cancel later
 * handle.cancel();
 * 
 * // Each tick
 * scheduler.tick();
 * ```
 */
export class Scheduler {
  private readonly taskScheduler: TaskScheduler;
  private readonly coroutineRunner: CoroutineRunner;

  /**
   * Create a new Scheduler.
   * 
   * @param getRuntimeMs - Function returning current world runtime in milliseconds
   * @param dispatchEvent - Function to dispatch events (for cross-thread cancellation)
   * @param config - Optional configuration
   */
  constructor(
    getRuntimeMs: () => number,
    dispatchEvent: EventDispatcher,
    config: SchedulerConfig = {}
  ) {
    this.taskScheduler = new TaskScheduler(getRuntimeMs);
    this.coroutineRunner = new CoroutineRunner(
      getRuntimeMs,
      dispatchEvent,
      config.emitCompletionEvents ?? false
    );
  }

  // ============================================
  // Callback API
  // ============================================

  /**
   * Schedule a callback to execute after a delay.
   * 
   * @param delayMs - Delay in milliseconds
   * @param callback - Function to execute
   * @returns TaskId for cancellation
   * 
   * @example
   * ```typescript
   * const taskId = scheduler.scheduleAfterMs(3000, () => {
   *   console.log('3 seconds passed!');
   * });
   * ```
   */
  scheduleAfterMs(delayMs: number, callback: () => void): TaskId {
    return this.taskScheduler.scheduleAfterMs(delayMs, callback);
  }

  /**
   * Schedule a callback to execute at a specific runtime.
   * 
   * @param runtimeMs - World runtime (in ms) when to execute
   * @param callback - Function to execute
   * @returns TaskId for cancellation
   */
  scheduleAt(runtimeMs: number, callback: () => void): TaskId {
    return this.taskScheduler.scheduleAt(runtimeMs, callback);
  }

  /**
   * Cancel a scheduled task.
   * 
   * @param taskId - ID of the task to cancel
   * @returns true if cancelled, false if not found or already executed
   */
  cancelTask(taskId: TaskId): boolean {
    return this.taskScheduler.cancelTask(taskId);
  }

  // ============================================
  // Coroutine API
  // ============================================

  /**
   * Start a coroutine and return a handle for management.
   * 
   * The coroutine runs immediately until its first yield, then
   * resumes on subsequent ticks when yield conditions are met.
   * 
   * @param coroutine - Generator to run
   * @param context - Coroutine context with executor and runtime
   * @returns Handle for cancellation and status queries
   * 
   * @example
   * ```typescript
   * function* mySequence(): Coroutine {
   *   console.log('Step 1');
   *   const ctx = yield waitMs(1000);
   *   console.log('Step 2, runtime:', ctx.runtime);
   *   ctx.executor.queueOperation(...);
   * }
   * 
   * const handle = scheduler.startCoroutine(mySequence(), { executor, runtime });
   * ```
   */
  startCoroutine(coroutine: Coroutine, context: CoroutineContext): CoroutineHandle {
    return this.coroutineRunner.start(coroutine, context);
  }

  /**
   * Start a coroutine that transforms `slot` on `owner`, replacing the one already in that slot.
   *
   * Removing the owner from the world cancels it.
   *
   * @example
   * ```typescript
   * scheduler.startFor(body.id, SkillStateComponent, prepare(body.id, skill, ms), { executor, runtime });
   * scheduler.cancelFor(body.id, SkillStateComponent); // interrupted
   * ```
   */
  startFor(owner: EntityId, slot: CoroutineSlot, coroutine: Coroutine, context: CoroutineContext): CoroutineHandle {
    return this.coroutineRunner.startFor(owner, slot, coroutine, context);
  }

  /** Cancel `owner`'s coroutine in `slot`. Returns true if one was running. */
  cancelFor(owner: EntityId, slot: CoroutineSlot): boolean {
    return this.coroutineRunner.cancelFor(owner, slot);
  }

  /** Cancel every coroutine `owner` holds. Returns how many were running. */
  cancelAllFor(owner: EntityId): number {
    return this.coroutineRunner.cancelAllFor(owner);
  }

  /**
   * Check if a coroutine is still running.
   * 
   * @param coroutineId - ID of the coroutine
   * @returns true if running, false if completed or cancelled
   */
  isCoroutineRunning(coroutineId: CoroutineId): boolean {
    return this.coroutineRunner.isRunning(coroutineId);
  }

  // ============================================
  // Event Handling
  // ============================================

  /**
   * Handle scheduler-related events.
   * 
   * Should be called by World when it receives scheduler events
   * (specifically `CoroutineCancelledEvent`).
   * 
   * @param event - The event to handle
   * @returns true if the event was handled
   */
  handleEvent(event: BaseEvent): boolean {
    if (event instanceof CoroutineCancelledEvent) {
      return this.coroutineRunner.handleCancellation(event.coroutineId);
    }
    return false;
  }

  // ============================================
  // Lifecycle
  // ============================================

  /**
   * Execute due tasks and resume ready coroutines.
   * 
   * Should be called once per tick by the World with the current context.
   * 
   * @param context - Current tick's coroutine context with fresh executor
   */
  tick(context: CoroutineContext): void {
    this.taskScheduler.tick();
    this.coroutineRunner.tick(context);
  }

  /**
   * Get counts of pending operations.
   */
  // eslint-disable-next-line no-restricted-syntax
  get pendingTasks(): number {
    return this.taskScheduler.pendingCount;
  }

  // eslint-disable-next-line no-restricted-syntax
  get activeCoroutines(): number {
    return this.coroutineRunner.activeCount;
  }

  /**
   * Clear all pending tasks and cancel all coroutines.
   */
  clear(): void {
    this.taskScheduler.clear();
    this.coroutineRunner.cancelAll();
  }
}

