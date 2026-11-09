import 'reflect-metadata';
import { expect } from 'chai';
import { World } from '../../src/core/World';
import { BaseSystem } from '../../src/core/System';
import { SystemFrequency } from '../../src/core/SystemFrequency';
import { DirtyFlag } from '../../src/core/DirtyFlag';
import { BaseEvent, GameEvent, EventBuilder } from '../../src/utils/EventTypes';
import { KeyInputEvent, DEFAULT_MODIFIERS, InputModifiers } from '../../src/utils/InputEvents';
import {
  Keys,
  InputMappingRegistry,
  Hotkey,
} from '../../src/input/InputMapping';
import { InputMappingSystem } from '../../src/input/InputMappingSystem';
import {
  MovementEvent,
  MoveUpEvent,
  MoveDownEvent,
  MoveLeftEvent,
  MoveRightEvent,
} from '../../src/input/MovementEvents';

describe('InputMapping', () => {
  beforeEach(() => {
    // Clear registry between tests
    InputMappingRegistry.clear();
  });

  describe('InputMappingRegistry', () => {
    it('should register hotkey binding', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      
      const eventClass = InputMappingRegistry.getEventClass('w', DEFAULT_MODIFIERS);
      expect(eventClass).to.equal(MoveUpEvent);
    });

    it('should handle case-insensitive key lookup', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      
      expect(InputMappingRegistry.getEventClass('W', DEFAULT_MODIFIERS)).to.equal(MoveUpEvent);
      expect(InputMappingRegistry.getEventClass('w', DEFAULT_MODIFIERS)).to.equal(MoveUpEvent);
    });

    it('should register with modifiers', () => {
      @GameEvent({ networkable: true })
      @Hotkey(Keys.W, { shift: true })
      class SprintUpEvent extends MovementEvent {
        get direction() { return { x: 0, y: -1 }; }
        
        static Builder = class implements EventBuilder<SprintUpEvent> {
          _action: 'down' | 'up' = 'down';
          _modifiers: InputModifiers = DEFAULT_MODIFIERS;
          _sourceEntityId?: string;

          static create() { return new this(); }
          static fromData(data: Record<string, unknown>) {
            return this.create()
              .withAction(data.action as 'down' | 'up')
              .withModifiers(data.modifiers as InputModifiers);
          }

          withAction(action: 'down' | 'up') { this._action = action; return this; }
          withModifiers(modifiers: InputModifiers) { this._modifiers = modifiers; return this; }
          withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }

          build() { return new SprintUpEvent(this._action, this._modifiers, this._sourceEntityId); }
        };
      }

      // Regular W should not match
      expect(InputMappingRegistry.getEventClass('w', DEFAULT_MODIFIERS)).to.be.undefined;
      
      // Shift+W should match
      const shiftMods: InputModifiers = { ...DEFAULT_MODIFIERS, shift: true };
      expect(InputMappingRegistry.getEventClass('w', shiftMods)).to.equal(SprintUpEvent);
    });

    it('should remap hotkey', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      expect(InputMappingRegistry.getEventClass('w')).to.equal(MoveUpEvent);
      
      // Remap to arrow key
      InputMappingRegistry.remap(MoveUpEvent, Keys.ARROW_UP);
      
      expect(InputMappingRegistry.getEventClass('w')).to.be.undefined;
      expect(InputMappingRegistry.getEventClass('ArrowUp')).to.equal(MoveUpEvent);
    });

    it('should get binding for event', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      
      const binding = InputMappingRegistry.getBindingForEvent(MoveUpEvent);
      expect(binding).to.not.be.undefined;
      expect(binding!.key).to.equal(Keys.W);
    });

    it('should get all bindings', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      InputMappingRegistry.register(Keys.S, MoveDownEvent);
      InputMappingRegistry.register(Keys.A, MoveLeftEvent);
      InputMappingRegistry.register(Keys.D, MoveRightEvent);
      
      const bindings = InputMappingRegistry.getAllBindings();
      expect(bindings).to.have.length(4);
    });

    it('should format binding for display', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      const binding = InputMappingRegistry.getBindingForEvent(MoveUpEvent)!;
      
      expect(InputMappingRegistry.formatBinding(binding)).to.equal('W');
    });

    it('should format binding with modifiers for display', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent, { ctrl: true, shift: true });
      const binding = InputMappingRegistry.getBindingForEvent(MoveUpEvent)!;
      
      expect(InputMappingRegistry.formatBinding(binding)).to.equal('Ctrl+Shift+W');
    });

    it('should check if key is bound', () => {
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      
      expect(InputMappingRegistry.isBound('w')).to.be.true;
      expect(InputMappingRegistry.isBound('x')).to.be.false;
    });
  });

  describe('@Hotkey decorator', () => {
    it('should auto-register on class decoration', () => {
      // Clear first
      InputMappingRegistry.clear();
      
      @GameEvent({ networkable: true })
      @Hotkey(Keys.X)
      class TestActionEvent extends BaseEvent {
        static Builder = class implements EventBuilder<TestActionEvent> {
          static create() { return new this(); }
          static fromData() { return this.create(); }
          build() { return new TestActionEvent(); }
        };
      }

      expect(InputMappingRegistry.getEventClass('x')).to.equal(TestActionEvent);
    });
  });

  describe('MovementEvents', () => {
    beforeEach(() => {
      // Re-import to register hotkeys
      // Note: hotkeys are registered when classes are decorated,
      // which happens on import. For tests, we manually register.
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      InputMappingRegistry.register(Keys.S, MoveDownEvent);
      InputMappingRegistry.register(Keys.A, MoveLeftEvent);
      InputMappingRegistry.register(Keys.D, MoveRightEvent);
    });

    it('should have correct directions', () => {
      const up = new MoveUpEvent('down');
      const down = new MoveDownEvent('down');
      const left = new MoveLeftEvent('down');
      const right = new MoveRightEvent('down');

      expect(up.direction).to.deep.equal({ x: 0, y: -1 });
      expect(down.direction).to.deep.equal({ x: 0, y: 1 });
      expect(left.direction).to.deep.equal({ x: -1, y: 0 });
      expect(right.direction).to.deep.equal({ x: 1, y: 0 });
    });

    it('should build via builder', () => {
      const event = MoveUpEvent.Builder.create()
        .withAction('up')
        .withModifiers({ ...DEFAULT_MODIFIERS, shift: true })
        .withSourceClientId('client-123')
        .withSourceEntityId('player-1')
        .build();

      expect(event.action).to.equal('up');
      expect(event.modifiers.shift).to.be.true;
      expect(event.sourceClientId).to.equal('client-123');
      expect(event.sourceEntityId).to.equal('player-1');
    });

    it('should include sourceClientId in all movement events', () => {
      const clientId = 'test-client-456';
      
      const upEvent = MoveUpEvent.Builder.create()
        .withSourceClientId(clientId)
        .build();
      const downEvent = MoveDownEvent.Builder.create()
        .withSourceClientId(clientId)
        .build();
      const leftEvent = MoveLeftEvent.Builder.create()
        .withSourceClientId(clientId)
        .build();
      const rightEvent = MoveRightEvent.Builder.create()
        .withSourceClientId(clientId)
        .build();

      expect(upEvent.sourceClientId).to.equal(clientId);
      expect(downEvent.sourceClientId).to.equal(clientId);
      expect(leftEvent.sourceClientId).to.equal(clientId);
      expect(rightEvent.sourceClientId).to.equal(clientId);
    });

    it('should default sourceClientId to empty string', () => {
      const event = MoveUpEvent.Builder.create().build();
      expect(event.sourceClientId).to.equal('');
    });
  });

  describe('InputMappingSystem', () => {
    let world: World;
    let receivedEvents: BaseEvent[];

    class MovementReceiverSystem extends BaseSystem {
      constructor() {
        super(
          'MovementReceiverSystem',
          0,
          SystemFrequency.EVERY_TICK,
          DirtyFlag.NONE,
          [MoveUpEvent, MoveDownEvent, MoveLeftEvent, MoveRightEvent]
        );
      }

      async execute() {}

      async handleEvent(event: BaseEvent) {
        receivedEvents.push(event);
      }
    }

    beforeEach(() => {
      world = new World();
      receivedEvents = [];
      
      // Register hotkeys
      InputMappingRegistry.clear();
      InputMappingRegistry.register(Keys.W, MoveUpEvent);
      InputMappingRegistry.register(Keys.S, MoveDownEvent);
      InputMappingRegistry.register(Keys.A, MoveLeftEvent);
      InputMappingRegistry.register(Keys.D, MoveRightEvent);
      
      // Register systems
      world.registerSystem(new InputMappingSystem());
      world.registerSystem(new MovementReceiverSystem());
    });

    it('should transform KeyInputEvent to MoveUpEvent', async () => {
      const keyEvent = KeyInputEvent.Builder.create()
        .withAction('down')
        .withKey('w')
        .withModifiers(DEFAULT_MODIFIERS)
        .withSourceClientId('client-1')
        .withSourceEntityId('player-1')
        .build();

      world.dispatchEvent(keyEvent);
      await world.update(16);

      expect(receivedEvents).to.have.length(1);
      expect(receivedEvents[0]).to.be.instanceOf(MoveUpEvent);
      
      const moveEvent = receivedEvents[0] as MoveUpEvent;
      expect(moveEvent.action).to.equal('down');
      expect(moveEvent.sourceEntityId).to.equal('player-1');
    });

    it('should transform all WASD keys', async () => {
      const keys = ['w', 'a', 's', 'd'];
      const expectedTypes = [MoveUpEvent, MoveLeftEvent, MoveDownEvent, MoveRightEvent];

      for (let i = 0; i < keys.length; i++) {
        receivedEvents = [];
        
        const keyEvent = KeyInputEvent.Builder.create()
          .withAction('down')
          .withKey(keys[i])
          .withModifiers(DEFAULT_MODIFIERS)
          .withSourceClientId('client-1')
          .build();

        world.dispatchEvent(keyEvent);
        await world.update(16);

        expect(receivedEvents).to.have.length(1);
        expect(receivedEvents[0]).to.be.instanceOf(expectedTypes[i]);
      }
    });

    it('should pass through unmapped keys', async () => {
      // 'x' is not mapped
      const keyEvent = KeyInputEvent.Builder.create()
        .withAction('down')
        .withKey('x')
        .withModifiers(DEFAULT_MODIFIERS)
        .withSourceClientId('client-1')
        .build();

      world.dispatchEvent(keyEvent);
      await world.update(16);

      // No movement events should be received
      expect(receivedEvents).to.have.length(0);
    });

    it('should preserve action (down/up) through transformation', async () => {
      // Key down
      const downEvent = KeyInputEvent.Builder.create()
        .withAction('down')
        .withKey('w')
        .withModifiers(DEFAULT_MODIFIERS)
        .withSourceClientId('client-1')
        .build();

      world.dispatchEvent(downEvent);
      await world.update(16);

      expect(receivedEvents).to.have.length(1);
      expect((receivedEvents[0] as MoveUpEvent).action).to.equal('down');

      receivedEvents = [];

      // Key up
      const upEvent = KeyInputEvent.Builder.create()
        .withAction('up')
        .withKey('w')
        .withModifiers(DEFAULT_MODIFIERS)
        .withSourceClientId('client-1')
        .build();

      world.dispatchEvent(upEvent);
      await world.update(16);

      expect(receivedEvents).to.have.length(1);
      expect((receivedEvents[0] as MoveUpEvent).action).to.equal('up');
    });

    it('should preserve modifiers through transformation', async () => {
      const shiftMods: InputModifiers = { ...DEFAULT_MODIFIERS, shift: true };
      
      const keyEvent = KeyInputEvent.Builder.create()
        .withAction('down')
        .withKey('w')
        .withModifiers(shiftMods)
        .withSourceClientId('client-1')
        .build();

      world.dispatchEvent(keyEvent);
      await world.update(16);

      expect(receivedEvents).to.have.length(1);
      expect((receivedEvents[0] as MoveUpEvent).modifiers.shift).to.be.true;
    });

    it('should preserve sourceClientId through transformation', async () => {
      const clientId = 'player-client-abc123';
      
      const keyEvent = KeyInputEvent.Builder.create()
        .withAction('down')
        .withKey('w')
        .withModifiers(DEFAULT_MODIFIERS)
        .withSourceClientId(clientId)
        .withSourceEntityId('player-entity-1')
        .build();

      world.dispatchEvent(keyEvent);
      await world.update(16);

      expect(receivedEvents).to.have.length(1);
      const moveEvent = receivedEvents[0] as MoveUpEvent;
      expect(moveEvent.sourceClientId).to.equal(clientId);
      expect(moveEvent.sourceEntityId).to.equal('player-entity-1');
    });

    it('should preserve sourceClientId for all mapped keys', async () => {
      const clientId = 'test-client-xyz';
      const keys = ['w', 'a', 's', 'd'];
      
      for (const key of keys) {
        receivedEvents = [];
        
        const keyEvent = KeyInputEvent.Builder.create()
          .withAction('down')
          .withKey(key)
          .withModifiers(DEFAULT_MODIFIERS)
          .withSourceClientId(clientId)
          .build();

        world.dispatchEvent(keyEvent);
        await world.update(16);

        expect(receivedEvents).to.have.length(1);
        expect((receivedEvents[0] as MovementEvent).sourceClientId).to.equal(clientId);
      }
    });
  });
});

