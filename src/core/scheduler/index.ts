/**
 * Scheduler module - Task and coroutine scheduling for game loops.
 * 
 * Provides two complementary APIs:
 * 
 * **Callback API** - One-shot callbacks at future times:
 * ```typescript
 * scheduler.scheduleAfterMs(5000, () => spawnBoss());
 * ```
 * 
 * **Coroutine API** - Multi-step sequences that pause across ticks:
 * ```typescript
 * function* cutscene(): Coroutine {
 *   yield waitMs(1000);
 *   showDialog('Hello!');
 *   yield waitUntil(() => dialogClosed);
 *   startBattle();
 * }
 * 
 * const handle = scheduler.startCoroutine(cutscene());
 * handle.cancel(); // Cancel if needed
 * ```
 * 
 * @module scheduler
 */

// Types
export type { CoroutineId, CoroutineHandle } from './CoroutineHandle';
export type { TaskId } from './TaskScheduler';
export type { SchedulerConfig } from './Scheduler';
export type { EventDispatcher as SchedulerEventDispatcher } from './CoroutineRunner';

// Yield instructions and coroutine context
export type {
  Coroutine,
  CoroutineContext,
  YieldInstruction,
  WaitForMs,
  WaitForTicks,
  WaitUntil,
  WaitForNextTick,
} from './YieldInstruction';

export {
  waitMs,
  waitTicks,
  waitUntil,
  nextTick,
} from './YieldInstruction';

// Events
export {
  CoroutineCancelledEvent,
  CoroutineCompletedEvent,
} from './events';

// Classes
export { TaskScheduler } from './TaskScheduler';
export { CoroutineRunner } from './CoroutineRunner';
export { Scheduler } from './Scheduler';

