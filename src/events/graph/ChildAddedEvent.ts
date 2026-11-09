import { BaseEvent, GameEvent } from '../../utils/EventTypes';
import { Entity } from '../../core/Entity';

/**
 * Event emitted when a child entity is added to a parent entity.
 * Fired for both slotted and unslotted children.
 * 
 * This is a graph-level event emitted directly by Entity methods
 * when parent/child relationships change. Systems can subscribe
 * to react to containment changes (e.g., recalculating encumbrance).
 * 
 * @example
 * ```typescript
 * class EncumbranceSystem extends BaseSystem {
 *   subscribedEvents = [ChildAddedEvent];
 *   
 *   handleEvent(event: ChildAddedEvent) {
 *     if (event.child.hasComponent(ContainableComponent)) {
 *       this.recalculateWeight(event.parent);
 *     }
 *   }
 * }
 * ```
 */
@GameEvent()
export class ChildAddedEvent extends BaseEvent {
  constructor(
    /** The parent entity that received the child */
    public readonly parent: Entity,
    /** The child entity that was added */
    public readonly child: Entity,
    /** The slot ID if placed in a named slot, null if unslotted */
    public readonly slotId: string | null,
  ) {
    super(parent.id, false); // Don't bubble
  }
}

