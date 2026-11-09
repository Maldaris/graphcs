import { BaseEvent, GameEvent } from '../../utils/EventTypes';
import { Entity } from '../../core/Entity';

/**
 * Event emitted when a child entity is removed from a parent entity.
 * Fired for both slotted and unslotted children.
 * 
 * This is a graph-level event emitted directly by Entity methods
 * when parent/child relationships change. Systems can subscribe
 * to react to containment changes (e.g., recalculating encumbrance).
 * 
 * Note: This event fires AFTER the child has been removed from the parent.
 * The child's parent reference may already be null or point to a new parent.
 * 
 * @example
 * ```typescript
 * class EncumbranceSystem extends BaseSystem {
 *   subscribedEvents = [ChildRemovedEvent];
 *   
 *   handleEvent(event: ChildRemovedEvent) {
 *     if (event.child.hasComponent(ContainableComponent)) {
 *       this.recalculateWeight(event.formerParent);
 *     }
 *   }
 * }
 * ```
 */
@GameEvent()
export class ChildRemovedEvent extends BaseEvent {
  constructor(
    /** The parent entity that lost the child */
    public readonly formerParent: Entity,
    /** The child entity that was removed */
    public readonly child: Entity,
    /** The slot ID if removed from a named slot, null if was unslotted */
    public readonly slotId: string | null,
  ) {
    super(formerParent.id, false); // Don't bubble
  }
}

