import { BaseEvent, GameEvent, EventField, EventBuilder } from '../../utils/EventTypes';
import { EntityId } from '../../utils/EntityId';

/**
 * Event for a player requesting to drop an item from their inventory to the world.
 * 
 * Sent from client when player clicks on the ground with an item in hand.
 * Server validates and places the item at the world position.
 * 
 * @example
 * ```typescript
 * // Client-side: user clicks on ground
 * const { drop } = useContainerActions(playerId);
 * onClick={(worldPos) => drop(worldPos)}
 * 
 * // Server-side: handle the request
 * class DropSystem extends BaseSystem {
 *   subscribedEvents = [DropRequestEvent];
 *   
 *   handleEvent(event: DropRequestEvent, executor: OperationExecutor) {
 *     const player = executor.getEntity(event.playerId);
 *     const inventory = player?.getComponent(InventoryComponent);
 *     // Get item from active hand slot, place in world...
 *   }
 * }
 * ```
 */
@GameEvent({ networkable: true })
export class DropRequestEvent extends BaseEvent {
  /** The player requesting the drop */
  @EventField() readonly playerId: EntityId;
  
  /** World position to drop the item at */
  @EventField() readonly worldX: number;
  
  @EventField() readonly worldY: number;

  constructor(
    playerId: EntityId,
    worldX: number,
    worldY: number,
  ) {
    super(playerId, false);
    this.playerId = playerId;
    this.worldX = worldX;
    this.worldY = worldY;
  }

  static Builder = class implements EventBuilder<DropRequestEvent> {
    _playerId: EntityId = '';
    _worldX = 0;
    _worldY = 0;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withPlayerId(data.playerId as EntityId)
        .withWorldX(data.worldX as number)
        .withWorldY(data.worldY as number);
    }

    withPlayerId(id: EntityId) { this._playerId = id; return this; }
    withWorldX(x: number) { this._worldX = x; return this; }
    withWorldY(y: number) { this._worldY = y; return this; }
    
    build(): DropRequestEvent {
      return new DropRequestEvent(this._playerId, this._worldX, this._worldY);
    }
  };
}

