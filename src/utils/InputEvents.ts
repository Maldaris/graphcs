import { EntityId } from './EntityId';
import { BaseEvent, GameEvent, EventField, EventBuilder } from './EventTypes';

// ============================================
// Input Modifiers
// ============================================

/**
 * Modifier keys state for input events
 */
export type InputModifiers = {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta?: boolean;  // Windows/Cmd key
};

/**
 * Default modifiers (all false)
 */
export const DEFAULT_MODIFIERS: InputModifiers = {
  ctrl: false,
  shift: false,
  alt: false,
  meta: false,
};

// ============================================
// Key Input Event
// ============================================

/**
 * Event for keyboard input (key press/release).
 * Used for movement, actions, hotkeys, etc.
 * 
 * @example
 * ```typescript
 * // In InputHandler
 * const event = KeyInputEvent.Builder.create()
 *   .withAction('down')
 *   .withKey('w')
 *   .withModifiers({ ctrl: false, shift: true, alt: false })
 *   .withSourceClientId(clientId)
 *   .build();
 * 
 * client.dispatchEvent(event);
 * 
 * // In MovementSystem
 * async handleEvent(event: BaseEvent, executor: OperationExecutor) {
 *   if (event instanceof KeyInputEvent) {
 *     const speed = event.modifiers.shift ? RUN_SPEED : WALK_SPEED;
 *     // ...
 *   }
 * }
 * ```
 */
@GameEvent({ networkable: true })
export class KeyInputEvent extends BaseEvent {
  @EventField() readonly action: 'down' | 'up';
  @EventField() readonly key: string;
  @EventField() readonly modifiers: InputModifiers;
  @EventField() readonly sourceClientId: string;

  constructor(
    action: 'down' | 'up',
    key: string,
    modifiers: InputModifiers,
    sourceClientId: string,
    sourceEntityId?: EntityId
  ) {
    super(sourceEntityId, false);  // Input events don't bubble
    this.action = action;
    this.key = key;
    this.modifiers = modifiers;
    this.sourceClientId = sourceClientId;
  }

  static Builder = class implements EventBuilder<KeyInputEvent> {
    _action: 'down' | 'up' = 'down';
    _key = '';
    _modifiers: InputModifiers = { ...DEFAULT_MODIFIERS };
    _sourceClientId = '';
    _sourceEntityId?: EntityId;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withAction(data.action as 'down' | 'up')
        .withKey(data.key as string)
        .withModifiers(data.modifiers as InputModifiers)
        .withSourceClientId(data.sourceClientId as string)
        .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
    }

    withAction(action: 'down' | 'up') { this._action = action; return this; }
    withKey(key: string) { this._key = key; return this; }
    withModifiers(m: InputModifiers) { this._modifiers = m; return this; }
    withSourceClientId(id: string) { this._sourceClientId = id; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

    build(): KeyInputEvent {
      return new KeyInputEvent(
        this._action,
        this._key,
        this._modifiers,
        this._sourceClientId,
        this._sourceEntityId
      );
    }
  };
}

// ============================================
// Pointer Input Event
// ============================================

/**
 * Mouse button identifiers
 */
export type MouseButton = 'left' | 'right' | 'middle';

/**
 * Event for pointer/mouse input (click, move, etc.).
 * Used for selecting entities, spawning, UI interaction, etc.
 * 
 * @example
 * ```typescript
 * // Click on canvas to spawn
 * const event = PointerInputEvent.Builder.create()
 *   .withAction('click')
 *   .withButton('left')
 *   .withPosition(worldX, worldY)
 *   .withSourceClientId(clientId)
 *   .build();
 * 
 * client.dispatchEvent(event);
 * 
 * // Click on entity
 * const event = PointerInputEvent.Builder.create()
 *   .withAction('click')
 *   .withButton('left')
 *   .withPosition(worldX, worldY)
 *   .withTargetEntityId(clickedEntity.id)
 *   .withSourceClientId(clientId)
 *   .build();
 * ```
 */
@GameEvent({ networkable: true })
export class PointerInputEvent extends BaseEvent {
  @EventField() readonly action: 'click' | 'down' | 'up' | 'move';
  @EventField() readonly button: MouseButton;
  @EventField() readonly x: number;
  @EventField() readonly y: number;
  @EventField() readonly modifiers: InputModifiers;
  @EventField() readonly sourceClientId: string;
  @EventField() readonly targetEntityId?: EntityId;

  constructor(
    action: 'click' | 'down' | 'up' | 'move',
    button: MouseButton,
    x: number,
    y: number,
    modifiers: InputModifiers,
    sourceClientId: string,
    targetEntityId?: EntityId,
    sourceEntityId?: EntityId
  ) {
    super(sourceEntityId, false);  // Input events don't bubble
    this.action = action;
    this.button = button;
    this.x = x;
    this.y = y;
    this.modifiers = modifiers;
    this.sourceClientId = sourceClientId;
    this.targetEntityId = targetEntityId;
  }

  static Builder = class implements EventBuilder<PointerInputEvent> {
    _action: 'click' | 'down' | 'up' | 'move' = 'click';
    _button: MouseButton = 'left';
    _x = 0;
    _y = 0;
    _modifiers: InputModifiers = { ...DEFAULT_MODIFIERS };
    _sourceClientId = '';
    _targetEntityId?: EntityId;
    _sourceEntityId?: EntityId;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withAction(data.action as 'click' | 'down' | 'up' | 'move')
        .withButton(data.button as MouseButton)
        .withPosition(data.x as number, data.y as number)
        .withModifiers(data.modifiers as InputModifiers)
        .withSourceClientId(data.sourceClientId as string)
        .withTargetEntityId(data.targetEntityId as EntityId | undefined)
        .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
    }

    withAction(action: 'click' | 'down' | 'up' | 'move') { this._action = action; return this; }
    withButton(button: MouseButton) { this._button = button; return this; }
    withPosition(x: number, y: number) { this._x = x; this._y = y; return this; }
    withModifiers(m: InputModifiers) { this._modifiers = m; return this; }
    withSourceClientId(id: string) { this._sourceClientId = id; return this; }
    withTargetEntityId(id?: EntityId) { this._targetEntityId = id; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

    build(): PointerInputEvent {
      return new PointerInputEvent(
        this._action,
        this._button,
        this._x,
        this._y,
        this._modifiers,
        this._sourceClientId,
        this._targetEntityId,
        this._sourceEntityId
      );
    }
  };
}

