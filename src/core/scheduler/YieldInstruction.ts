/**
 * Yield instructions for coroutines.
 * 
 * These types represent different ways a coroutine can pause execution
 * and specify when it should resume.
 */

import type { OperationExecutor } from '../SystemOperation';

// ============================================
// Coroutine Context
// ============================================

/**
 * Context passed to coroutines on each resume.
 * 
 * This ensures coroutines always have access to the current tick's
 * executor, rather than a stale reference from when they started.
 */
export type CoroutineContext = {
  /** The current tick's operation executor */
  readonly executor: OperationExecutor;
  /** Current world runtime in milliseconds */
  readonly runtime: number;
};

// ============================================
// Yield Instruction Types
// ============================================

/**
 * Wait for a specified duration in milliseconds.
 */
export type WaitForMs = {
  readonly type: 'waitMs';
  readonly ms: number;
};

/**
 * Wait for a specified number of ticks.
 */
export type WaitForTicks = {
  readonly type: 'waitTicks';
  readonly ticks: number;
};

/**
 * Wait until a condition function returns true.
 * The condition is checked each tick.
 */
export type WaitUntil = {
  readonly type: 'waitUntil';
  readonly condition: () => boolean;
};

/**
 * Wait for the next tick (yield control, resume immediately next tick).
 */
export type WaitForNextTick = {
  readonly type: 'nextTick';
};

/**
 * Union type of all yield instructions.
 */
export type YieldInstruction =
  | WaitForMs
  | WaitForTicks
  | WaitUntil
  | WaitForNextTick;

// ============================================
// Coroutine Type
// ============================================

/**
 * A coroutine is a generator that yields YieldInstructions and receives
 * CoroutineContext on each resume.
 * 
 * After each yield, the coroutine receives a fresh CoroutineContext
 * containing the current tick's executor. This ensures operations
 * queued after yielding go to the correct executor.
 * 
 * @example
 * ```typescript
 * function* myCoroutine(): Coroutine {
 *   console.log('Starting...');
 *   const ctx = yield waitMs(1000);
 *   console.log('After 1 second, runtime:', ctx.runtime);
 *   ctx.executor.queueOperation(...);
 * }
 * ```
 */
export type Coroutine = Generator<YieldInstruction, void, CoroutineContext>;

// ============================================
// Helper Functions
// ============================================

/**
 * Create a yield instruction to wait for a duration.
 * 
 * @param ms - Duration to wait in milliseconds
 * @returns YieldInstruction for use with `yield`
 * 
 * @example
 * ```typescript
 * yield waitMs(500);  // Wait 500ms
 * ```
 */
export function waitMs(ms: number): WaitForMs {
  return { type: 'waitMs', ms };
}

/**
 * Create a yield instruction to wait for a number of ticks.
 * 
 * @param ticks - Number of ticks to wait
 * @returns YieldInstruction for use with `yield`
 * 
 * @example
 * ```typescript
 * yield waitTicks(5);  // Wait 5 ticks
 * ```
 */
export function waitTicks(ticks: number): WaitForTicks {
  return { type: 'waitTicks', ticks };
}

/**
 * Create a yield instruction to wait until a condition is true.
 * The condition is checked each tick until it returns true.
 * 
 * @param condition - Function that returns true when ready to resume
 * @returns YieldInstruction for use with `yield`
 * 
 * @example
 * ```typescript
 * yield waitUntil(() => door.isOpen);
 * ```
 */
export function waitUntil(condition: () => boolean): WaitUntil {
  return { type: 'waitUntil', condition };
}

/**
 * Create a yield instruction to wait for the next tick.
 * Useful for yielding control without a specific wait time.
 * 
 * @returns YieldInstruction for use with `yield`
 * 
 * @example
 * ```typescript
 * yield nextTick();  // Resume on next tick
 * ```
 */
export function nextTick(): WaitForNextTick {
  return { type: 'nextTick' };
}

