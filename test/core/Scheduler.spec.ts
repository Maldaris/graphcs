import 'reflect-metadata';
import { expect } from 'chai';
import {
  Scheduler,
  TaskScheduler,
  CoroutineRunner,
  waitMs,
  waitTicks,
  waitUntil,
  nextTick,
  CoroutineCancelledEvent,
  CoroutineCompletedEvent,
} from '../../src/core/scheduler';
import type { Coroutine, CoroutineContext } from '../../src/core/scheduler';
import type { BaseEvent } from '../../src/utils/EventTypes';
import type { OperationExecutor } from '../../src/core/SystemOperation';
import { BaseComponent } from '../../src/core/Component';

class ChargeComponent extends BaseComponent {}
class CraftComponent extends BaseComponent {}

// Mock executor for tests
function createMockContext(runtime: number): CoroutineContext {
  return {
    executor: {} as OperationExecutor,
    runtime,
  };
}

// ============================================
// TaskScheduler Tests
// ============================================

describe('TaskScheduler', () => {
  let runtime: number;
  let scheduler: TaskScheduler;

  beforeEach(() => {
    runtime = 0;
    scheduler = new TaskScheduler(() => runtime);
  });

  describe('scheduleAfterMs', () => {
    it('should execute callback after specified delay', () => {
      let executed = false;
      scheduler.scheduleAfterMs(100, () => { executed = true; });

      scheduler.tick();
      expect(executed).to.be.false;

      runtime = 100;
      scheduler.tick();
      expect(executed).to.be.true;
    });

    it('should return a unique task ID', () => {
      const id1 = scheduler.scheduleAfterMs(100, () => {});
      const id2 = scheduler.scheduleAfterMs(100, () => {});
      expect(id1).to.not.equal(id2);
    });

    it('should execute multiple callbacks in order', () => {
      const order: number[] = [];
      scheduler.scheduleAfterMs(200, () => order.push(2));
      scheduler.scheduleAfterMs(100, () => order.push(1));
      scheduler.scheduleAfterMs(300, () => order.push(3));

      runtime = 300;
      scheduler.tick();
      expect(order).to.deep.equal([1, 2, 3]);
    });
  });

  describe('scheduleAt', () => {
    it('should execute at specific runtime', () => {
      let executed = false;
      runtime = 50;
      scheduler.scheduleAt(150, () => { executed = true; });

      scheduler.tick();
      expect(executed).to.be.false;

      runtime = 150;
      scheduler.tick();
      expect(executed).to.be.true;
    });
  });

  describe('cancelTask', () => {
    it('should prevent callback from executing', () => {
      let executed = false;
      const taskId = scheduler.scheduleAfterMs(100, () => { executed = true; });

      scheduler.cancelTask(taskId);
      runtime = 200;
      scheduler.tick();
      expect(executed).to.be.false;
    });

    it('should return true when cancelling existing task', () => {
      const taskId = scheduler.scheduleAfterMs(100, () => {});
      expect(scheduler.cancelTask(taskId)).to.be.true;
    });

    it('should return false when cancelling non-existent task', () => {
      expect(scheduler.cancelTask('nonexistent')).to.be.false;
    });

    it('should return false when cancelling already executed task', () => {
      const taskId = scheduler.scheduleAfterMs(100, () => {});
      runtime = 200;
      scheduler.tick();
      expect(scheduler.cancelTask(taskId)).to.be.false;
    });
  });

  describe('pendingCount', () => {
    it('should track pending tasks', () => {
      expect(scheduler.pendingCount).to.equal(0);
      scheduler.scheduleAfterMs(100, () => {});
      expect(scheduler.pendingCount).to.equal(1);
      scheduler.scheduleAfterMs(200, () => {});
      expect(scheduler.pendingCount).to.equal(2);
    });

    it('should decrease after execution', () => {
      scheduler.scheduleAfterMs(100, () => {});
      runtime = 200;
      scheduler.tick();
      expect(scheduler.pendingCount).to.equal(0);
    });
  });

  describe('clear', () => {
    it('should remove all pending tasks', () => {
      scheduler.scheduleAfterMs(100, () => {});
      scheduler.scheduleAfterMs(200, () => {});
      scheduler.clear();
      expect(scheduler.pendingCount).to.equal(0);
    });
  });

  describe('error handling', () => {
    it('should continue executing tasks after one throws', () => {
      const order: number[] = [];
      scheduler.scheduleAfterMs(100, () => order.push(1));
      scheduler.scheduleAfterMs(100, () => { throw new Error('test error'); });
      scheduler.scheduleAfterMs(100, () => order.push(3));

      runtime = 100;
      scheduler.tick();
      expect(order).to.deep.equal([1, 3]);
    });
  });
});

// ============================================
// CoroutineRunner Tests
// ============================================

describe('CoroutineRunner', () => {
  let runtime: number;
  let dispatchedEvents: BaseEvent[];
  let runner: CoroutineRunner;

  beforeEach(() => {
    runtime = 0;
    dispatchedEvents = [];
    runner = new CoroutineRunner(
      () => runtime,
      (event) => dispatchedEvents.push(event),
      true // emit completion events
    );
  });

  describe('start', () => {
    it('should run coroutine until first yield', () => {
      const steps: string[] = [];
      function* testCoroutine(): Coroutine {
        steps.push('start');
        yield waitMs(100);
        steps.push('after yield');
      }

      runner.start(testCoroutine(), createMockContext(runtime));
      expect(steps).to.deep.equal(['start']);
    });

    it('should return a handle with id', () => {
      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }
      const handle = runner.start(testCoroutine(), createMockContext(runtime));
      expect(handle.id).to.be.a('string');
      expect(handle.id.startsWith('coroutine_')).to.be.true;
    });

    it('should complete immediately if generator has no yields', () => {
      const steps: string[] = [];
      // eslint-disable-next-line require-yield
      function* testCoroutine(): Coroutine {
        steps.push('complete');
      }

      const handle = runner.start(testCoroutine(), createMockContext(runtime));
      expect(steps).to.deep.equal(['complete']);
      expect(handle.isRunning).to.be.false;
    });
  });

  describe('waitMs', () => {
    it('should resume after specified time', () => {
      const steps: string[] = [];
      function* testCoroutine(): Coroutine {
        steps.push('1');
        yield waitMs(100);
        steps.push('2');
        yield waitMs(100);
        steps.push('3');
      }

      runner.start(testCoroutine(), createMockContext(runtime));
      expect(steps).to.deep.equal(['1']);

      runtime = 50;
      runner.tick(createMockContext(runtime));
      expect(steps).to.deep.equal(['1']);

      runtime = 100;
      runner.tick(createMockContext(runtime));
      expect(steps).to.deep.equal(['1', '2']);

      runtime = 200;
      runner.tick(createMockContext(runtime));
      expect(steps).to.deep.equal(['1', '2', '3']);
    });
  });

  describe('waitTicks', () => {
    it('should resume after specified ticks', () => {
      const steps: string[] = [];
      function* testCoroutine(): Coroutine {
        steps.push('1');
        yield waitTicks(2);
        steps.push('2');
      }

      runner.start(testCoroutine(), createMockContext(runtime));
      expect(steps).to.deep.equal(['1']);

      runner.tick(createMockContext(runtime)); // tick 1
      expect(steps).to.deep.equal(['1']);

      runner.tick(createMockContext(runtime)); // tick 2
      expect(steps).to.deep.equal(['1', '2']);
    });
  });

  describe('waitUntil', () => {
    it('should resume when condition becomes true', () => {
      let condition = false;
      const steps: string[] = [];
      function* testCoroutine(): Coroutine {
        steps.push('1');
        yield waitUntil(() => condition);
        steps.push('2');
      }

      runner.start(testCoroutine(), createMockContext(runtime));
      expect(steps).to.deep.equal(['1']);

      runner.tick(createMockContext(runtime));
      expect(steps).to.deep.equal(['1']);

      condition = true;
      runner.tick(createMockContext(runtime));
      expect(steps).to.deep.equal(['1', '2']);
    });
  });

  describe('nextTick', () => {
    it('should resume on next tick', () => {
      const steps: string[] = [];
      function* testCoroutine(): Coroutine {
        steps.push('1');
        yield nextTick();
        steps.push('2');
      }

      runner.start(testCoroutine(), createMockContext(runtime));
      expect(steps).to.deep.equal(['1']);

      runner.tick(createMockContext(runtime));
      expect(steps).to.deep.equal(['1', '2']);
    });
  });

  describe('cancellation', () => {
    it('should stop coroutine on cancel', () => {
      const steps: string[] = [];
      function* testCoroutine(): Coroutine {
        steps.push('1');
        yield waitMs(100);
        steps.push('2');
      }

      const handle = runner.start(testCoroutine(), createMockContext(runtime));
      handle.cancel();

      // Process the cancellation event
      const cancelEvent = dispatchedEvents.find(e => e instanceof CoroutineCancelledEvent) as CoroutineCancelledEvent;
      expect(cancelEvent).to.exist;
      runner.handleCancellation(cancelEvent.coroutineId);

      runtime = 200;
      runner.tick(createMockContext(runtime));
      expect(steps).to.deep.equal(['1']);
    });

    it('should run finally block on cancel', () => {
      const steps: string[] = [];
      function* testCoroutine(): Coroutine {
        try {
          steps.push('start');
          yield waitMs(100);
          steps.push('after yield');
        } finally {
          steps.push('finally');
        }
      }

      const handle = runner.start(testCoroutine(), createMockContext(runtime));
      handle.cancel();
      runner.handleCancellation(handle.id);
      runner.tick(createMockContext(runtime));

      expect(steps).to.include('finally');
      expect(steps).to.not.include('after yield');
    });

    it('should set isRunning to false after cancel', () => {
      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }

      const handle = runner.start(testCoroutine(), createMockContext(runtime));
      expect(handle.isRunning).to.be.true;

      handle.cancel();
      runner.handleCancellation(handle.id);
      runner.tick(createMockContext(runtime));

      expect(handle.isRunning).to.be.false;
    });
  });

  describe('completion events', () => {
    it('should emit CoroutineCompletedEvent on natural completion', () => {
      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }

      runner.start(testCoroutine(), createMockContext(runtime));
      runtime = 100;
      runner.tick(createMockContext(runtime));

      const completionEvent = dispatchedEvents.find(
        e => e instanceof CoroutineCompletedEvent
      ) as CoroutineCompletedEvent;
      expect(completionEvent).to.exist;
      expect(completionEvent.wasCancelled).to.be.false;
    });

    it('should emit CoroutineCompletedEvent with wasCancelled=true on cancel', () => {
      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }

      const handle = runner.start(testCoroutine(), createMockContext(runtime));
      handle.cancel();
      runner.handleCancellation(handle.id);
      runner.tick(createMockContext(runtime));

      const completionEvent = dispatchedEvents.find(
        e => e instanceof CoroutineCompletedEvent
      ) as CoroutineCompletedEvent;
      expect(completionEvent).to.exist;
      expect(completionEvent.wasCancelled).to.be.true;
    });
  });

  describe('activeCount', () => {
    it('should track active coroutines', () => {
      expect(runner.activeCount).to.equal(0);

      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }

      runner.start(testCoroutine(), createMockContext(runtime));
      runner.start(testCoroutine(), createMockContext(runtime));
      expect(runner.activeCount).to.equal(2);

      runtime = 100;
      runner.tick(createMockContext(runtime));
      expect(runner.activeCount).to.equal(0);
    });
  });

  describe('cancelAll', () => {
    it('should cancel all running coroutines', () => {
      const finallyCalled: string[] = [];
      function* testCoroutine(id: string): Coroutine {
        try {
          yield waitMs(100);
        } finally {
          finallyCalled.push(id);
        }
      }

      runner.start(testCoroutine('a'), createMockContext(runtime));
      runner.start(testCoroutine('b'), createMockContext(runtime));
      runner.cancelAll();

      expect(finallyCalled).to.include('a');
      expect(finallyCalled).to.include('b');
      expect(runner.activeCount).to.equal(0);
    });
  });

  describe('owned slots', () => {
    function* step(log: string[], label: string, ms: number): Coroutine {
      try {
        yield waitMs(ms);
        log.push(label);
      } finally {
        log.push(`${label}:end`);
      }
    }

    it('replaces the coroutine already in the slot', () => {
      const log: string[] = [];
      const first = runner.startFor('body', ChargeComponent, step(log, 'first', 100), createMockContext(runtime));
      const second = runner.startFor('body', ChargeComponent, step(log, 'second', 100), createMockContext(runtime));
      expect(first.isRunning).to.be.false;
      expect(second.isRunning).to.be.true;

      runtime = 100;
      runner.tick(createMockContext(runtime));
      expect(log).to.deep.equal(['first:end', 'second', 'second:end']);
      expect(runner.activeCount).to.equal(0);
    });

    it('keeps slots apart by owner and by component class', () => {
      const log: string[] = [];
      runner.startFor('a', ChargeComponent, step(log, 'a-charge', 100), createMockContext(runtime));
      runner.startFor('a', CraftComponent, step(log, 'a-craft', 100), createMockContext(runtime));
      runner.startFor('b', ChargeComponent, step(log, 'b-charge', 100), createMockContext(runtime));

      expect(runner.cancelFor('a', ChargeComponent)).to.be.true;
      expect(runner.cancelFor('a', ChargeComponent)).to.be.false;
      runtime = 100;
      runner.tick(createMockContext(runtime));
      expect(log).to.have.members(['a-charge:end', 'a-craft', 'a-craft:end', 'b-charge', 'b-charge:end']);
    });

    it('cancels everything an owner holds, without resuming it', () => {
      const log: string[] = [];
      runner.startFor('a', ChargeComponent, step(log, 'charge', 100), createMockContext(runtime));
      runner.startFor('a', CraftComponent, step(log, 'craft', 100), createMockContext(runtime));

      expect(runner.cancelAllFor('a')).to.equal(2);
      expect(runner.cancelAllFor('a')).to.equal(0);
      runtime = 100;
      runner.tick(createMockContext(runtime));
      expect(log).to.have.members(['charge:end', 'craft:end']);
      expect(runner.activeCount).to.equal(0);
    });

    it('frees the slot when the coroutine finishes, so a later cancel is a no-op', () => {
      const log: string[] = [];
      runner.startFor('a', ChargeComponent, step(log, 'charge', 100), createMockContext(runtime));
      runtime = 100;
      runner.tick(createMockContext(runtime));
      expect(runner.cancelFor('a', ChargeComponent)).to.be.false;
    });

    it('lets a finishing coroutine start its successor in the same slot, first resumed next tick', () => {
      const log: string[] = [];
      function* chain(ctx0: CoroutineContext): Coroutine {
        yield waitMs(100);
        log.push('loaded');
        runner.startFor('a', ChargeComponent, step(log, 'process', 0), ctx0);
      }
      runner.startFor('a', ChargeComponent, chain(createMockContext(runtime)), createMockContext(runtime));
      runtime = 100;
      runner.tick(createMockContext(runtime));
      expect(log).to.deep.equal(['loaded']);
      runner.tick(createMockContext(runtime));
      expect(log).to.deep.equal(['loaded', 'process', 'process:end']);
      expect(runner.cancelFor('a', ChargeComponent)).to.be.false;
    });
  });
});

// ============================================
// Scheduler Facade Tests
// ============================================

describe('Scheduler', () => {
  let runtime: number;
  let dispatchedEvents: BaseEvent[];
  let scheduler: Scheduler;

  beforeEach(() => {
    runtime = 0;
    dispatchedEvents = [];
    scheduler = new Scheduler(
      () => runtime,
      (event) => {
        dispatchedEvents.push(event);
        // Auto-handle cancellation events
        if (event instanceof CoroutineCancelledEvent) {
          scheduler.handleEvent(event);
        }
      },
      { emitCompletionEvents: true }
    );
  });

  describe('combined API', () => {
    it('should run both tasks and coroutines', () => {
      const order: string[] = [];

      scheduler.scheduleAfterMs(50, () => order.push('task'));

      function* testCoroutine(): Coroutine {
        order.push('coroutine-start');
        yield waitMs(100);
        order.push('coroutine-end');
      }
      scheduler.startCoroutine(testCoroutine(), createMockContext(runtime));

      runtime = 50;
      scheduler.tick(createMockContext(runtime));
      expect(order).to.deep.equal(['coroutine-start', 'task']);

      runtime = 100;
      scheduler.tick(createMockContext(runtime));
      expect(order).to.deep.equal(['coroutine-start', 'task', 'coroutine-end']);
    });
  });

  describe('handleEvent', () => {
    it('should handle CoroutineCancelledEvent', () => {
      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }

      const handle = scheduler.startCoroutine(testCoroutine(), createMockContext(runtime));
      expect(scheduler.isCoroutineRunning(handle.id)).to.be.true;

      // Simulate cross-thread cancellation via event
      const event = new CoroutineCancelledEvent(handle.id);
      scheduler.handleEvent(event);
      scheduler.tick(createMockContext(runtime));

      expect(scheduler.isCoroutineRunning(handle.id)).to.be.false;
    });
  });

  describe('counts', () => {
    it('should report pending tasks and active coroutines', () => {
      expect(scheduler.pendingTasks).to.equal(0);
      expect(scheduler.activeCoroutines).to.equal(0);

      scheduler.scheduleAfterMs(100, () => {});
      expect(scheduler.pendingTasks).to.equal(1);

      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }
      scheduler.startCoroutine(testCoroutine(), createMockContext(runtime));
      expect(scheduler.activeCoroutines).to.equal(1);
    });
  });

  describe('clear', () => {
    it('should clear all tasks and coroutines', () => {
      scheduler.scheduleAfterMs(100, () => {});
      function* testCoroutine(): Coroutine {
        yield waitMs(100);
      }
      scheduler.startCoroutine(testCoroutine(), createMockContext(runtime));

      scheduler.clear();
      expect(scheduler.pendingTasks).to.equal(0);
      expect(scheduler.activeCoroutines).to.equal(0);
    });
  });
});

