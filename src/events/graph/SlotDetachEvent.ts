import { BaseEvent, GameEvent } from '../../utils/EventTypes';
import { Entity } from '../../core/Entity';

/**
 * Event emitted when an occupied named slot is forcibly unregistered.
 * 
 * This occurs when a component like InventoryComponent is removed and
 * calls entity.unregisterSlot() on slots that still contain children.
 * Systems can listen to this to handle "forced drops" - items that
 * need to be placed somewhere when their container goes away.
 * 
 * Unlike ChildRemovedEvent, this specifically indicates the slot itself
 * was removed (not just the child moved out). Use this for cleanup logic
 * like dropping items at the entity's feet.
 * 
 * @example
 * ```typescript
 * class DropOnDetachSystem extends BaseSystem {
 *   subscribedEvents = [SlotDetachEvent];
 *   
 *   handleEvent(event: SlotDetachEvent) {
 *     // Item was forcibly removed from slot (e.g., belt unequipped)
 *     // Drop it at the parent's feet
 *     const position = event.formerParent.getComponent(PositionComponent);
 *     if (position) {
 *       event.child.addComponent(
 *         PositionComponent.Builder.create()
 *           .withX(position.x)
 *           .withY(position.y)
 *           .build()
 *       );
 *     }
 *   }
 * }
 * ```
 */
@GameEvent()
export class SlotDetachEvent extends BaseEvent {
  constructor(
    /** The entity that had the slot unregistered */
    public readonly formerParent: Entity,
    /** The child entity that was in the slot */
    public readonly child: Entity,
    /** The slot ID that was unregistered */
    public readonly slotId: string,
  ) {
    super(formerParent.id, false); // Don't bubble
  }
}

