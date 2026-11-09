import { BaseEvent, GameEvent, EventField, EventBuilder } from '../../utils/EventTypes';
import { EntityId } from '../../utils/EntityId';

/**
 * Mouse button used for interaction.
 */
export type InteractionButton = 'left' | 'right' | 'middle';

/**
 * Event for a user interacting with an inventory slot.
 * 
 * Generic interaction event - game logic decides what clicking a slot means:
 * - Left-click: swap with active hand
 * - Right-click: open context menu, use item, etc.
 * 
 * @example
 * ```typescript
 * // Client-side: user clicks on slot
 * const { clickSlot } = useContainerActions(playerId);
 * onClick={() => clickSlot('leftHand', 'left')}
 * 
 * // Server-side: handle based on game rules
 * class InventoryInteractionSystem extends BaseSystem {
 *   subscribedEvents = [SlotInteractionEvent];
 *   
 *   handleEvent(event: SlotInteractionEvent, executor: OperationExecutor) {
 *     if (event.button === 'left') {
 *       // Swap with active hand
 *     } else if (event.button === 'right') {
 *       // Use item or open context menu
 *     }
 *   }
 * }
 * ```
 */
@GameEvent({ networkable: true })
export class SlotInteractionEvent extends BaseEvent {
  /** The player performing the interaction */
  @EventField() readonly playerId: EntityId;
  
  /** The container entity being interacted with */
  @EventField() readonly containerId: EntityId;
  
  /** The slot being interacted with */
  @EventField() readonly slotId: string;
  
  /** Which mouse button was used */
  @EventField() readonly button: InteractionButton;

  constructor(
    playerId: EntityId,
    containerId: EntityId,
    slotId: string,
    button: InteractionButton,
  ) {
    super(playerId, false);
    this.playerId = playerId;
    this.containerId = containerId;
    this.slotId = slotId;
    this.button = button;
  }

  static Builder = class implements EventBuilder<SlotInteractionEvent> {
    _playerId: EntityId = '';
    _containerId: EntityId = '';
    _slotId = '';
    _button: InteractionButton = 'left';

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withPlayerId(data.playerId as EntityId)
        .withContainerId(data.containerId as EntityId)
        .withSlotId(data.slotId as string)
        .withButton(data.button as InteractionButton);
    }

    withPlayerId(id: EntityId) { this._playerId = id; return this; }
    withContainerId(id: EntityId) { this._containerId = id; return this; }
    withSlotId(id: string) { this._slotId = id; return this; }
    withButton(b: InteractionButton) { this._button = b; return this; }
    
    build(): SlotInteractionEvent {
      return new SlotInteractionEvent(
        this._playerId,
        this._containerId,
        this._slotId,
        this._button,
      );
    }
  };
}

