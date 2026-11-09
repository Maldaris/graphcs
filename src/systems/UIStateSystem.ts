import { BaseSystem, Side, SystemSide } from '../core/System';
import { Entity } from '../core/Entity';
import { DirtyFlag } from '../core/DirtyFlag';
import { OperationExecutor } from '../core/SystemOperation';
import { SystemFrequency } from '../core/SystemFrequency';
import { getDirtyFlagForComponent } from '../core/Component';
import { UIComponentChangedEvent, ComponentClass } from '../events/ui';

/**
 * Client-side system that emits UIComponentChangedEvent when UI-relevant components change.
 * 
 * This system bridges the ECS dirty flag system with React's reactivity model.
 * When an entity has DirtyFlag.UI set, the system:
 * 1. Iterates over the entity's components
 * 2. Finds components whose dirtyFlag includes UI
 * 3. Emits UIComponentChangedEvent for each such component
 * 4. Clears the UI flag
 * 
 * React hooks subscribe to these events and trigger re-renders when their
 * subscribed entity+component pair changes.
 * 
 * @example
 * ```typescript
 * // Register on client's ReplicatedWorld
 * world.addSystem(new UIStateSystem());
 * 
 * // Components opt-in to UI reactivity:
 * class InventoryComponent extends BaseComponent {
 *   static readonly dirtyFlag = DirtyFlag.CONTENTS | DirtyFlag.UI;
 *   // ...
 * }
 * ```
 */
@Side(SystemSide.CLIENT)
export class UIStateSystem extends BaseSystem {
  constructor() {
    super(
      'UIStateSystem',
      1000, // Low priority - run after other systems
      SystemFrequency.EVERY_TICK,
      DirtyFlag.UI,
      [], // No event subscriptions
    );
  }

  /**
   * Process an entity with UI dirty flag.
   * Find all components that have UI in their dirtyFlag and emit events.
   */
  async execute(entity: Entity, _dt: number, executor: OperationExecutor): Promise<void> {
    // Iterate over all components on this entity
    for (const component of entity.components.values()) {
      const componentDirtyFlag = getDirtyFlagForComponent(component);
      
      // Check if this component type has UI flag in its definition
      if ((componentDirtyFlag & DirtyFlag.UI) !== 0) {
        // Get the component class reference
        const componentClass = component.constructor as ComponentClass;
        
        // Emit event with a random nonce for cache busting
        const event = new UIComponentChangedEvent(
          entity.id,
          componentClass,
          Math.random(),
        );
        
        executor.enqueueEvent(event);
      }
    }
    
    // Clear the UI flag on this entity
    entity.clearDirty(DirtyFlag.UI);
  }

  /**
   * No event handling for this system.
   */
  async handleEvent(): Promise<void> {
    // No-op
  }
}

