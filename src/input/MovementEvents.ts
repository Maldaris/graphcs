import 'reflect-metadata';
import { BaseEvent, GameEvent, EventField, EventBuilder } from '../utils/EventTypes';
import { InputModifiers, DEFAULT_MODIFIERS } from '../utils/InputEvents';
import { EntityId } from '../utils/EntityId';
import { Keys, Hotkey } from './InputMapping';

// ============================================
// Movement Direction Type
// ============================================

export type Direction = {
  x: number;
  y: number;
};

// ============================================
// Base Movement Event
// ============================================

/**
 * Base class for movement events.
 * Movement events represent directional movement intent, triggered by keyboard input.
 * 
 * The `action` field indicates whether movement started ('down') or stopped ('up').
 * Systems can use this to set/clear velocity appropriately.
 * 
 * Note: This is abstract and not networkable - subclasses define their own serialization.
 */
export abstract class MovementEvent extends BaseEvent {
  @EventField()
  readonly action: 'down' | 'up';
  
  @EventField()
  readonly modifiers: InputModifiers;

  @EventField()
  readonly sourceClientId: string;

  /** Get the movement direction for this event type */
  abstract get direction(): Direction;

  constructor(
    action: 'down' | 'up',
    modifiers: InputModifiers = DEFAULT_MODIFIERS,
    sourceClientId: string = '',
    sourceEntityId?: EntityId
  ) {
    super(sourceEntityId, false);
    this.action = action;
    this.modifiers = modifiers;
    this.sourceClientId = sourceClientId;
  }
}

// ============================================
// Directional Movement Events
// ============================================

@GameEvent({ networkable: true })
@Hotkey(Keys.W)
export class MoveUpEvent extends MovementEvent {
  get direction(): Direction { return { x: 0, y: -1 }; }

  static Builder = class implements EventBuilder<MoveUpEvent> {
    _action: 'down' | 'up' = 'down';
    _modifiers: InputModifiers = DEFAULT_MODIFIERS;
    _sourceClientId: string = '';
    _sourceEntityId?: EntityId;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withAction(data.action as 'down' | 'up')
        .withModifiers(data.modifiers as InputModifiers)
        .withSourceClientId(data.sourceClientId as string)
        .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
    }

    withAction(action: 'down' | 'up') { this._action = action; return this; }
    withModifiers(modifiers: InputModifiers) { this._modifiers = modifiers; return this; }
    withSourceClientId(id: string) { this._sourceClientId = id; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

    build() { return new MoveUpEvent(this._action, this._modifiers, this._sourceClientId, this._sourceEntityId); }
  };
}

@GameEvent({ networkable: true })
@Hotkey(Keys.S)
export class MoveDownEvent extends MovementEvent {
  get direction(): Direction { return { x: 0, y: 1 }; }

  static Builder = class implements EventBuilder<MoveDownEvent> {
    _action: 'down' | 'up' = 'down';
    _modifiers: InputModifiers = DEFAULT_MODIFIERS;
    _sourceClientId: string = '';
    _sourceEntityId?: EntityId;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withAction(data.action as 'down' | 'up')
        .withModifiers(data.modifiers as InputModifiers)
        .withSourceClientId(data.sourceClientId as string)
        .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
    }

    withAction(action: 'down' | 'up') { this._action = action; return this; }
    withModifiers(modifiers: InputModifiers) { this._modifiers = modifiers; return this; }
    withSourceClientId(id: string) { this._sourceClientId = id; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

    build() { return new MoveDownEvent(this._action, this._modifiers, this._sourceClientId, this._sourceEntityId); }
  };
}

@GameEvent({ networkable: true })
@Hotkey(Keys.A)
export class MoveLeftEvent extends MovementEvent {
  get direction(): Direction { return { x: -1, y: 0 }; }

  static Builder = class implements EventBuilder<MoveLeftEvent> {
    _action: 'down' | 'up' = 'down';
    _modifiers: InputModifiers = DEFAULT_MODIFIERS;
    _sourceClientId: string = '';
    _sourceEntityId?: EntityId;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withAction(data.action as 'down' | 'up')
        .withModifiers(data.modifiers as InputModifiers)
        .withSourceClientId(data.sourceClientId as string)
        .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
    }

    withAction(action: 'down' | 'up') { this._action = action; return this; }
    withModifiers(modifiers: InputModifiers) { this._modifiers = modifiers; return this; }
    withSourceClientId(id: string) { this._sourceClientId = id; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

    build() { return new MoveLeftEvent(this._action, this._modifiers, this._sourceClientId, this._sourceEntityId); }
  };
}

@GameEvent({ networkable: true })
@Hotkey(Keys.D)
export class MoveRightEvent extends MovementEvent {
  get direction(): Direction { return { x: 1, y: 0 }; }

  static Builder = class implements EventBuilder<MoveRightEvent> {
    _action: 'down' | 'up' = 'down';
    _modifiers: InputModifiers = DEFAULT_MODIFIERS;
    _sourceClientId: string = '';
    _sourceEntityId?: EntityId;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withAction(data.action as 'down' | 'up')
        .withModifiers(data.modifiers as InputModifiers)
        .withSourceClientId(data.sourceClientId as string)
        .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
    }

    withAction(action: 'down' | 'up') { this._action = action; return this; }
    withModifiers(modifiers: InputModifiers) { this._modifiers = modifiers; return this; }
    withSourceClientId(id: string) { this._sourceClientId = id; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

    build() { return new MoveRightEvent(this._action, this._modifiers, this._sourceClientId, this._sourceEntityId); }
  };
}

