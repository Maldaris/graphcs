import { BaseSystem } from '../core/System';
import { SystemFrequency } from '../core/SystemFrequency';
import { DirtyFlag } from '../core/DirtyFlag';
import { Entity } from '../core/Entity';
import { OperationExecutor } from '../core/SystemOperation';
import { BaseEvent, EventRegistry } from '../utils/EventTypes';
import { KeyInputEvent } from '../utils/InputEvents';
import { InputMappingRegistry, HotkeyMappableBuilder } from './InputMapping';

/**
 * System that transforms raw KeyInputEvents into game-specific events
 * based on the registered hotkey bindings.
 * 
 * This system:
 * 1. Receives KeyInputEvent from the input layer
 * 2. Looks up the corresponding event class in InputMappingRegistry
 * 3. Replaces the KeyInputEvent with the mapped event (e.g., MoveUpEvent)
 * 4. The replacement is dispatched inline to subscribed systems
 * 
 * Register with high priority (negative number) so it runs before
 * systems that consume movement events.
 * 
 * @example
 * ```typescript
 * // Register the system
 * world.registerSystem(new InputMappingSystem());
 * 
 * // Import movement events to register their hotkeys
 * import '@phoenix-sector/graphcs/input/MovementEvents';
 * 
 * // Now KeyInputEvent('w') → MoveUpEvent
 * ```
 */
export class InputMappingSystem extends BaseSystem {
  constructor(priority = -100) {
    super(
      'InputMappingSystem',
      priority,
      SystemFrequency.EVERY_TICK,
      DirtyFlag.NONE,
      [KeyInputEvent]
    );
  }

  async execute(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _entity: Entity, _dt: number,  _executor: OperationExecutor
  ): Promise<void> {
    // This system only handles events, no per-entity processing
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async handleEvent(event: BaseEvent, _executor: OperationExecutor): Promise<void> {
    if (!(event instanceof KeyInputEvent)) return;

    // Look up the mapped event class for this key + modifiers
    const MappedEventClass = InputMappingRegistry.getEventClass(
      event.key,
      event.modifiers
    );

    if (!MappedEventClass) {
      // No mapping for this key, let it pass through unmodified
      return;
    }

    // Get the builder class from EventRegistry (type-safe)
    const builderClass = EventRegistry.getBuilderClass(MappedEventClass);
    if (!builderClass) {
      console.warn(
        `[InputMappingSystem] Mapped event class ${MappedEventClass.name} has no registered Builder. ` +
        `Ensure it's decorated with @GameEvent({ networkable: true }).`
      );
      return;
    }

    // Build the replacement event with context from the original KeyInputEvent
    // Cast to HotkeyMappableBuilder which defines the optional with* methods
    const builder = builderClass.create() as HotkeyMappableBuilder<BaseEvent>;
    
    // Set common properties if builder supports them
    builder.withAction?.(event.action);
    builder.withModifiers?.(event.modifiers);
    builder.withSourceEntityId?.(event.sourceEntityId);
    builder.withSourceClientId?.(event.sourceClientId);

    const mappedEvent = builder.build();

    // Replace the KeyInputEvent with the mapped event
    event.replaceWith(mappedEvent);
  }
}

