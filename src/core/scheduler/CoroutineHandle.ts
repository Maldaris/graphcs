/**
 * Handle for a running coroutine.
 * 
 * Returned by `scheduler.startCoroutine()` and provides
 * cancellation and status querying capabilities.
 * 
 * Cancellation is ID-based and works across threads via events.
 */

/**
 * Unique identifier for a coroutine.
 */
export type CoroutineId = string;

/**
 * Handle to a running coroutine.
 * 
 * Systems should store this handle if they need to:
 * - Cancel the coroutine later
 * - Check if the coroutine is still running
 * 
 * Cancellation works across threads because `cancel()` dispatches
 * a `CoroutineCancelledEvent` rather than directly mutating state.
 * 
 * @example
 * ```typescript
 * class MySystem {
 *   private activeCoroutine: CoroutineHandle | null = null;
 *   
 *   startTask() {
 *     // Cancel any existing task
 *     this.activeCoroutine?.cancel();
 *     
 *     // Start new coroutine and store handle
 *     this.activeCoroutine = scheduler.startCoroutine(this.myCoroutine());
 *   }
 *   
 *   stopTask() {
 *     this.activeCoroutine?.cancel();
 *     this.activeCoroutine = null;
 *   }
 * }
 * ```
 */
export type CoroutineHandle = {
  /**
   * Cancel the coroutine by dispatching a CoroutineCancelledEvent.
   * 
   * The coroutine will stop at the next yield point. If the coroutine
   * has a `finally` block, it will be executed for cleanup.
   * 
   * This works across threads because it uses the event system.
   * Calling cancel on an already completed or cancelled coroutine is a no-op.
   */
  cancel(): void;

  /**
   * Whether the coroutine is still running.
   * 
   * Returns `false` if the coroutine has completed naturally or was cancelled.
   * 
   * Note: In cross-thread scenarios, this reflects the state at the time
   * of the last synchronization.
   */
  readonly isRunning: boolean;

  /**
   * Unique ID for this coroutine.
   * 
   * Can be used for debugging, logging, or cross-thread cancellation
   * by dispatching CoroutineCancelledEvent directly.
   */
  readonly id: CoroutineId;
};

