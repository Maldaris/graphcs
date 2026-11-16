import 'reflect-metadata';
import { expect } from 'chai';
import { World } from '../../src/core/World';
import { BaseSystem } from '../../src/core/System';
import { SystemFrequency } from '../../src/core/SystemFrequency';
import { BaseEvent, GameEvent } from '../../src/utils/EventTypes';
import { DirtyFlag } from '../../src/core/DirtyFlag';
import { Entity } from '../../src/core/Entity';
import { OperationExecutor, OperationFactory } from '../../src/core/SystemOperation';

// ============================================
// Test Events
// ============================================

@GameEvent()
class RawInputEvent extends BaseEvent {
  constructor(
    public readonly key: string,
    sourceEntityId?: string
  ) {
    super(sourceEntityId, false);
  }
}

@GameEvent()
class MappedActionEvent extends BaseEvent {
  constructor(
    public readonly action: string,
    sourceEntityId?: string
  ) {
    super(sourceEntityId, false);
  }
}

@GameEvent()
class FinalEvent extends BaseEvent {
  constructor(
    public readonly data: string,
    sourceEntityId?: string
  ) {
    super(sourceEntityId, false);
  }
}

@GameEvent({ immediate: true })
class LifecycleEvent extends BaseEvent {}

@GameEvent()
class UnrelatedEvent extends BaseEvent {
  constructor(sourceEntityId?: string) {
    super(sourceEntityId, false);
  }
}

// ============================================
// Test Systems
// ============================================

class InputMappingSystem extends BaseSystem {
  public eventsReceived: BaseEvent[] = [];
  public keyToAction: Map<string, string>;

  constructor(keyToAction: Map<string, string>, priority = -100) {
    super(
      'InputMappingSystem',
      priority,
      SystemFrequency.EVERY_TICK,
      DirtyFlag.NONE,
      [RawInputEvent]
    );
    this.keyToAction = keyToAction;
  }

  async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {}

  async handleEvent(event: BaseEvent, _executor: OperationExecutor): Promise<void> {
    this.eventsReceived.push(event);
    
    if (event instanceof RawInputEvent) {
      const action = this.keyToAction.get(event.key);
      if (action) {
        event.replaceWith(new MappedActionEvent(action, event.sourceEntityId));
      }
    }
  }
}

class ActionHandlerSystem extends BaseSystem {
  public eventsReceived: BaseEvent[] = [];

  constructor(priority = 0) {
    super(
      'ActionHandlerSystem',
      priority,
      SystemFrequency.EVERY_TICK,
      DirtyFlag.NONE,
      [MappedActionEvent]
    );
  }

  async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {}

  async handleEvent(event: BaseEvent, _executor: OperationExecutor): Promise<void> {
    this.eventsReceived.push(event);
  }
}

class FinalHandlerSystem extends BaseSystem {
  public eventsReceived: BaseEvent[] = [];

  constructor(priority = 0) {
    super(
      'FinalHandlerSystem',
      priority,
      SystemFrequency.EVERY_TICK,
      DirtyFlag.NONE,
      [FinalEvent]
    );
  }

  async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {}

  async handleEvent(event: BaseEvent, _executor: OperationExecutor): Promise<void> {
    this.eventsReceived.push(event);
  }
}

class ChainedTransformerSystem extends BaseSystem {
  public eventsReceived: BaseEvent[] = [];

  constructor(priority = 0) {
    super(
      'ChainedTransformerSystem',
      priority,
      SystemFrequency.EVERY_TICK,
      DirtyFlag.NONE,
      [MappedActionEvent]
    );
  }

  async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {}

  async handleEvent(event: BaseEvent, _executor: OperationExecutor): Promise<void> {
    this.eventsReceived.push(event);
    
    if (event instanceof MappedActionEvent && event.action === 'chain_me') {
      event.replaceWith(new FinalEvent('chained!', event.sourceEntityId));
    }
  }
}

class CatchAllSystem extends BaseSystem {
  public eventsReceived: BaseEvent[] = [];

  constructor(priority = 100) {
    super(
      'CatchAllSystem',
      priority,
      SystemFrequency.EVERY_TICK,
      DirtyFlag.NONE,
      ['*']
    );
  }

  async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {}

  async handleEvent(event: BaseEvent, _executor: OperationExecutor): Promise<void> {
    this.eventsReceived.push(event);
  }
}

class LowPriorityRawHandler extends BaseSystem {
  public eventsReceived: BaseEvent[] = [];

  constructor() {
    super(
      'LowPriorityRawHandler',
      100, // Low priority (runs after InputMappingSystem)
      SystemFrequency.EVERY_TICK,
      DirtyFlag.NONE,
      [RawInputEvent]
    );
  }

  async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {}

  async handleEvent(event: BaseEvent, _executor: OperationExecutor): Promise<void> {
    this.eventsReceived.push(event);
  }
}

// ============================================
// Tests
// ============================================

describe('EventDispatcher', () => {
  describe('Event Replacement', () => {
    it('should replace event and dispatch to correct systems', async () => {
      const world = new World();
      const keyBindings = new Map([['w', 'move_up']]);
      
      const inputMapper = new InputMappingSystem(keyBindings);
      const actionHandler = new ActionHandlerSystem();
      
      world.registerSystem(inputMapper);
      world.registerSystem(actionHandler);
      
      // Dispatch raw input event
      world.dispatchEvent(new RawInputEvent('w'));
      await world.update(16);
      
      // InputMappingSystem should receive RawInputEvent
      expect(inputMapper.eventsReceived).to.have.length(1);
      expect(inputMapper.eventsReceived[0]).to.be.instanceOf(RawInputEvent);
      
      // ActionHandlerSystem should receive MappedActionEvent (the replacement)
      expect(actionHandler.eventsReceived).to.have.length(1);
      expect(actionHandler.eventsReceived[0]).to.be.instanceOf(MappedActionEvent);
      expect((actionHandler.eventsReceived[0] as MappedActionEvent).action).to.equal('move_up');
    });

    it('should not dispatch to remaining systems after replacement', async () => {
      const world = new World();
      const keyBindings = new Map([['w', 'move_up']]);
      
      const inputMapper = new InputMappingSystem(keyBindings, -100);
      const lowPriorityHandler = new LowPriorityRawHandler();
      
      world.registerSystem(inputMapper);
      world.registerSystem(lowPriorityHandler);
      
      world.dispatchEvent(new RawInputEvent('w'));
      await world.update(16);
      
      // InputMappingSystem replaces the event
      expect(inputMapper.eventsReceived).to.have.length(1);
      
      // LowPriorityRawHandler should NOT receive the raw event (it was replaced)
      expect(lowPriorityHandler.eventsReceived).to.have.length(0);
    });

    it('should process systems in priority order', async () => {
      const world = new World();
      const executionOrder: string[] = [];
      
      class OrderTrackerA extends BaseSystem {
        constructor() {
          super('OrderTrackerA', 50, SystemFrequency.EVERY_TICK, DirtyFlag.NONE, [RawInputEvent]);
        }
        async execute() {}
        async handleEvent() { executionOrder.push('A'); }
      }
      
      class OrderTrackerB extends BaseSystem {
        constructor() {
          super('OrderTrackerB', -10, SystemFrequency.EVERY_TICK, DirtyFlag.NONE, [RawInputEvent]);
        }
        async execute() {}
        async handleEvent() { executionOrder.push('B'); }
      }
      
      class OrderTrackerC extends BaseSystem {
        constructor() {
          super('OrderTrackerC', 100, SystemFrequency.EVERY_TICK, DirtyFlag.NONE, [RawInputEvent]);
        }
        async execute() {}
        async handleEvent() { executionOrder.push('C'); }
      }
      
      // Register in arbitrary order
      world.registerSystem(new OrderTrackerA());
      world.registerSystem(new OrderTrackerC());
      world.registerSystem(new OrderTrackerB());
      
      world.dispatchEvent(new RawInputEvent('x'));
      await world.update(16);
      
      // Should execute in priority order: B (-10), A (50), C (100)
      expect(executionOrder).to.deep.equal(['B', 'A', 'C']);
    });

    it('should handle chained replacements (A → B → C)', async () => {
      const world = new World();
      const keyBindings = new Map([['x', 'chain_me']]);
      
      const inputMapper = new InputMappingSystem(keyBindings, -100);
      const chainedTransformer = new ChainedTransformerSystem(-50);
      const finalHandler = new FinalHandlerSystem();
      
      world.registerSystem(inputMapper);
      world.registerSystem(chainedTransformer);
      world.registerSystem(finalHandler);
      
      // Dispatch: RawInput('x') → MappedAction('chain_me') → Final('chained!')
      world.dispatchEvent(new RawInputEvent('x'));
      await world.update(16);
      
      // InputMapper receives RawInput, transforms to MappedAction
      expect(inputMapper.eventsReceived).to.have.length(1);
      expect(inputMapper.eventsReceived[0]).to.be.instanceOf(RawInputEvent);
      
      // ChainedTransformer receives MappedAction, transforms to Final
      expect(chainedTransformer.eventsReceived).to.have.length(1);
      expect(chainedTransformer.eventsReceived[0]).to.be.instanceOf(MappedActionEvent);
      
      // FinalHandler receives Final
      expect(finalHandler.eventsReceived).to.have.length(1);
      expect(finalHandler.eventsReceived[0]).to.be.instanceOf(FinalEvent);
      expect((finalHandler.eventsReceived[0] as FinalEvent).data).to.equal('chained!');
    });

    it('should not replace if key not in bindings', async () => {
      const world = new World();
      const keyBindings = new Map([['w', 'move_up']]);
      
      const inputMapper = new InputMappingSystem(keyBindings);
      const actionHandler = new ActionHandlerSystem();
      
      world.registerSystem(inputMapper);
      world.registerSystem(actionHandler);
      
      // Dispatch unmapped key
      world.dispatchEvent(new RawInputEvent('x'));
      await world.update(16);
      
      // InputMappingSystem receives event but doesn't replace it
      expect(inputMapper.eventsReceived).to.have.length(1);
      
      // ActionHandlerSystem should NOT receive anything (no MappedActionEvent was created)
      expect(actionHandler.eventsReceived).to.have.length(0);
    });

    it('should preserve sourceEntityId through replacement', async () => {
      const world = new World();
      const keyBindings = new Map([['w', 'move_up']]);
      
      const inputMapper = new InputMappingSystem(keyBindings);
      const actionHandler = new ActionHandlerSystem();
      
      world.registerSystem(inputMapper);
      world.registerSystem(actionHandler);
      
      const sourceId = 'player-123';
      world.dispatchEvent(new RawInputEvent('w', sourceId));
      await world.update(16);
      
      // Replacement event should have same sourceEntityId
      expect(actionHandler.eventsReceived).to.have.length(1);
      expect(actionHandler.eventsReceived[0].sourceEntityId).to.equal(sourceId);
    });

    it('should dispatch replacement to catch-all systems', async () => {
      const world = new World();
      const keyBindings = new Map([['w', 'move_up']]);
      
      // InputMapper priority -100, CatchAll priority 100
      // InputMapper runs first, replaces event, CatchAll never sees original
      const inputMapper = new InputMappingSystem(keyBindings, -100);
      const catchAll = new CatchAllSystem(100);
      
      world.registerSystem(inputMapper);
      world.registerSystem(catchAll);
      
      world.dispatchEvent(new RawInputEvent('w'));
      await world.update(16);
      
      // CatchAll has lower priority than InputMapper, so it runs after.
      // Since InputMapper replaces the event, CatchAll only sees the replacement.
      expect(catchAll.eventsReceived).to.have.length(1);
      expect(catchAll.eventsReceived[0]).to.be.instanceOf(MappedActionEvent);
    });

    it('should dispatch original to catch-all if catch-all has higher priority', async () => {
      const world = new World();
      const keyBindings = new Map([['w', 'move_up']]);
      
      // CatchAll priority -200 (runs before InputMapper -100)
      const catchAll = new CatchAllSystem(-200);
      const inputMapper = new InputMappingSystem(keyBindings, -100);
      
      world.registerSystem(inputMapper);
      world.registerSystem(catchAll);
      
      world.dispatchEvent(new RawInputEvent('w'));
      await world.update(16);
      
      // CatchAll runs first (sees RawInputEvent), then InputMapper replaces,
      // then replacement dispatches to CatchAll again (sees MappedActionEvent)
      expect(catchAll.eventsReceived).to.have.length(2);
      expect(catchAll.eventsReceived[0]).to.be.instanceOf(RawInputEvent);
      expect(catchAll.eventsReceived[1]).to.be.instanceOf(MappedActionEvent);
    });
  });

  describe('BaseEvent.replaceWith()', () => {
    it('should set replacement and stop propagation', () => {
      const original = new RawInputEvent('w');
      const replacement = new MappedActionEvent('move_up');
      
      expect(original.replacement).to.be.undefined;
      expect(original.wasReplaced).to.be.false;
      expect(original.propagationStopped).to.be.false;
      
      original.replaceWith(replacement);
      
      expect(original.replacement).to.equal(replacement);
      expect(original.wasReplaced).to.be.true;
      expect(original.propagationStopped).to.be.true;
    });
  });

  describe('stopPropagation()', () => {
    it('should prevent remaining systems from receiving event', async () => {
      const world = new World();
      const receivedBy: string[] = [];
      
      class StopperSystem extends BaseSystem {
        constructor() {
          super('StopperSystem', -100, SystemFrequency.EVERY_TICK, DirtyFlag.NONE, [RawInputEvent]);
        }
        async execute() {}
        async handleEvent(event: BaseEvent) {
          receivedBy.push('Stopper');
          event.stopPropagation();
        }
      }
      
      class AfterStopperSystem extends BaseSystem {
        constructor() {
          super('AfterStopperSystem', 100, SystemFrequency.EVERY_TICK, DirtyFlag.NONE, [RawInputEvent]);
        }
        async execute() {}
        async handleEvent() {
          receivedBy.push('AfterStopper');
        }
      }
      
      world.registerSystem(new StopperSystem());
      world.registerSystem(new AfterStopperSystem());
      
      world.dispatchEvent(new RawInputEvent('x'));
      await world.update(16);
      
      // Only Stopper should receive the event
      expect(receivedBy).to.deep.equal(['Stopper']);
    });
  });

  describe('Immediate events', () => {
    it('applies operations queued by every handler, not only the first', async () => {
      const world = new World();
      const doomed = new Entity('doomed');
      world.registerEntity(doomed);
      const handler = (name: string, priority: number, queue: (executor: OperationExecutor) => void) =>
        new BaseSystem.Builder(name)
          .withPriority(priority)
          .withFrequency(SystemFrequency.EVERY_TICK)
          .withDirtyFlag(DirtyFlag.NONE)
          .withEventTypes([LifecycleEvent])
          .withEventHandler(async (_event, executor) => queue(executor))
          .build();
      world.registerSystem(handler('first', 0, () => {}));
      world.registerSystem(handler('second', 1, executor => executor.queueOperation(OperationFactory.deleteEntity('doomed'))));

      world.dispatchEvent(new LifecycleEvent());
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(world.getEntity('doomed')).to.be.undefined;
    });
  });
});
