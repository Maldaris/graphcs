import { BaseEvent, GameEvent, EventField, EventBuilder } from '../../utils/EventTypes';
import { EntityId } from '../../utils/EntityId';

/**
 * Event for a player requesting to pick up an item from the world.
 * 
 * Sent from client when player clicks on an item in the world.
 * Server validates (proximity, item exists, hand available) and either:
 * - Executes the pickup (moves item to player's active hand slot)
 * - Emits TransferRejectedEvent with reasons
 * 
 * @example
 * ```typescript
 * // Client-side: user clicks on item
 * const { pickup } = useContainerActions(playerId);
 * onClick={() => pickup(targetEntityId)}
 * 
 * // Server-side: handle the request
 * class PickupSystem extends BaseSystem {
 *   subscribedEvents = [PickupRequestEvent];
 *   
 *   handleEvent(event: PickupRequestEvent, executor: OperationExecutor) {
 *     const player = executor.getEntity(event.playerId);
 *     const target = executor.getEntity(event.targetEntityId);
 *     // Validate and execute...
 *   }
 * }
 * ```
 */
@GameEvent({ networkable: true })
export class PickupRequestEvent extends BaseEvent {
  /** The player requesting the pickup */
  @EventField() readonly playerId: EntityId;
  
  /** The entity to pick up */
  @EventField() readonly targetEntityId: EntityId;

  constructor(
    playerId: EntityId,
    targetEntityId: EntityId,
  ) {
    super(playerId, false);
    this.playerId = playerId;
    this.targetEntityId = targetEntityId;
  }

  static Builder = class implements EventBuilder<PickupRequestEvent> {
    _playerId: EntityId = '';
    _targetEntityId: EntityId = '';

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withPlayerId(data.playerId as EntityId)
        .withTargetEntityId(data.targetEntityId as EntityId);
    }

    withPlayerId(id: EntityId) { this._playerId = id; return this; }
    withTargetEntityId(id: EntityId) { this._targetEntityId = id; return this; }
    
    build(): PickupRequestEvent {
      return new PickupRequestEvent(this._playerId, this._targetEntityId);
    }
  };
}

