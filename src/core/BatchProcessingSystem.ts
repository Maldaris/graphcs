import { BaseSystem } from './System';
import { OperationExecutor } from './SystemOperation';

/**
 * Abstract base for systems that collect data during event/entity processing
 * and batch-process it in afterExecute.
 *
 * This pattern solves the visibility problem where queued operations aren't
 * visible to other calculations in the same tick. Instead of processing
 * effects immediately, systems collect pending changes and process them
 * all at once after entity processing completes.
 *
 * Subclasses manage their own state structure and implement:
 * - clearCollectedState(): Reset state at start of each tick
 * - hasCollectedData(): Return true if there's data to process
 * - processBatch(): Process all collected data and emit operations
 *
 * @example
 * ```typescript
 * class MySmoothingSystem extends BatchProcessingSystem {
 *   private pendingChanges = new Map<string, Position>();
 *
 *   protected clearCollectedState(): void {
 *     this.pendingChanges.clear();
 *   }
 *
 *   protected hasCollectedData(): boolean {
 *     return this.pendingChanges.size > 0;
 *   }
 *
 *   protected async processBatch(executor: OperationExecutor): Promise<void> {
 *     // Calculate junctions, emit update operations
 *     for (const [key, pos] of this.pendingChanges) {
 *       // ... batch processing logic
 *     }
 *   }
 *
 *   async handleEvent(event: SpawnEvent, executor: OperationExecutor) {
 *     this.pendingChanges.set(key, event.position);
 *     // Queue create operation...
 *   }
 * }
 * ```
 */
export abstract class BatchProcessingSystem extends BaseSystem {
  /**
   * Clear collected state at start of each tick.
   * Subclasses should reset their Maps, Sets, arrays, etc.
   */
  protected abstract clearCollectedState(): void;

  /**
   * Return true if there's collected data to process.
   */
  protected abstract hasCollectedData(): boolean;

  /**
   * Process all collected data and emit operations.
   * Called in afterExecute if hasCollectedData() returns true.
   *
   * @param executor - Operation executor for queueing operations
   */
  protected abstract processBatch(executor: OperationExecutor): Promise<void>;

  /**
   * Called at the start of each tick.
   * Note: We do NOT clear state here because events are processed BEFORE
   * system execution. State is cleared AFTER batch processing in afterExecute.
   */
  onTickStart(): void {
    // Don't clear here - state from event handling would be lost
    // State is cleared after processBatch in afterExecute
  }

  /**
   * Processes batch if data was collected, then clears state.
   * Subclasses can override to add additional post-execute logic,
   * but should call super.afterExecute() at the end.
   *
   * @param executor - Operation executor for queueing operations
   */
  async afterExecute(executor: OperationExecutor): Promise<void> {
    if (this.hasCollectedData()) {
      await this.processBatch(executor);
    }
    // Clear state AFTER processing, ready for next tick's event handling
    this.clearCollectedState();
  }
}

