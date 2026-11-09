/**
 * TaskScheduler - Callback-based task scheduling.
 * 
 * Manages one-shot callbacks that execute at a future time.
 * For multi-step sequences, use coroutines instead.
 */

/**
 * Unique identifier for a scheduled task.
 */
export type TaskId = string;

/**
 * Internal representation of a scheduled task.
 */
type ScheduledTask = {
  readonly id: TaskId;
  readonly executeAtMs: number;
  readonly callback: () => void;
  cancelled: boolean;
};

/**
 * Callback-based task scheduler.
 * 
 * Schedules callbacks to execute at future times. Tasks are sorted by
 * execution time for efficient tick processing.
 * 
 * @example
 * ```typescript
 * const scheduler = new TaskScheduler(() => world.runtime);
 * 
 * // Schedule a callback in 5 seconds
 * const taskId = scheduler.scheduleAfterMs(5000, () => {
 *   console.log('5 seconds passed!');
 * });
 * 
 * // Cancel before it fires
 * scheduler.cancelTask(taskId);
 * 
 * // Called each tick by World
 * scheduler.tick();
 * ```
 */
export class TaskScheduler {
  private tasks: Map<TaskId, ScheduledTask> = new Map();
  private taskQueue: ScheduledTask[] = [];
  private nextTaskId = 0;

  /**
   * Create a new TaskScheduler.
   * 
   * @param getRuntimeMs - Function that returns the current world runtime in milliseconds
   */
  constructor(private readonly getRuntimeMs: () => number) {}

  /**
   * Schedule a callback to execute after a delay.
   * 
   * @param delayMs - Delay in milliseconds before executing
   * @param callback - Function to execute
   * @returns TaskId for cancellation
   */
  scheduleAfterMs(delayMs: number, callback: () => void): TaskId {
    const executeAtMs = this.getRuntimeMs() + delayMs;
    return this.scheduleAt(executeAtMs, callback);
  }

  /**
   * Schedule a callback to execute at a specific runtime.
   * 
   * @param runtimeMs - World runtime (in ms) when to execute
   * @param callback - Function to execute
   * @returns TaskId for cancellation
   */
  scheduleAt(runtimeMs: number, callback: () => void): TaskId {
    const id = this.generateId();
    const task: ScheduledTask = {
      id,
      executeAtMs: runtimeMs,
      callback,
      cancelled: false,
    };

    this.tasks.set(id, task);
    this.insertSorted(task);

    return id;
  }

  /**
   * Cancel a scheduled task.
   * 
   * @param taskId - ID of the task to cancel
   * @returns true if task was found and cancelled, false if not found or already executed
   */
  cancelTask(taskId: TaskId): boolean {
    const task = this.tasks.get(taskId);
    if (task && !task.cancelled) {
      task.cancelled = true;
      return true;
    }
    return false;
  }

  /**
   * Execute all tasks that are due.
   * 
   * Called each tick by the World. Executes tasks in chronological order.
   * Multiple tasks may execute in a single tick if the frame was long.
   */
  tick(): void {
    const currentTime = this.getRuntimeMs();

    // Execute all due tasks
    while (this.taskQueue.length > 0 && this.taskQueue[0].executeAtMs <= currentTime) {
      const task = this.taskQueue.shift()!;
      this.tasks.delete(task.id);

      if (!task.cancelled) {
        try {
          task.callback();
        } catch (error) {
          console.error(`[TaskScheduler] Task ${task.id} threw:`, error);
        }
      }
    }
  }

  /**
   * Get the number of pending tasks.
   */
  // eslint-disable-next-line no-restricted-syntax
  get pendingCount(): number {
    return this.tasks.size;
  }

  /**
   * Clear all pending tasks.
   */
  clear(): void {
    this.tasks.clear();
    this.taskQueue = [];
  }

  /**
   * Generate a unique task ID.
   */
  private generateId(): TaskId {
    return `task_${this.nextTaskId++}`;
  }

  /**
   * Insert a task into the queue maintaining sorted order by executeAtMs.
   * Tasks with the same execution time maintain insertion order (stable sort).
   */
  private insertSorted(task: ScheduledTask): void {
    // Binary search for insertion point
    // Use <= to insert after existing tasks with same time (stable insertion)
    let low = 0;
    let high = this.taskQueue.length;

    while (low < high) {
      const mid = (low + high) >>> 1;
      if (this.taskQueue[mid].executeAtMs <= task.executeAtMs) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }

    this.taskQueue.splice(low, 0, task);
  }
}

