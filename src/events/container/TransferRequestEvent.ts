import { BaseEvent, GameEvent, EventField, EventBuilder } from '../../utils/EventTypes';
import { EntityId } from '../../utils/EntityId';

/**
 * Source or target location for a transfer.
 */
export type TransferLocation = {
  /** Container entity ID */
  containerId: EntityId;
  /** Slot within the container */
  slotId: string;
};

/**
 * Event proposing an item transfer between containers.
 * Used for validation before committing the transfer.
 * 
 * Systems can listen and validate constraints (weight, volume, slot compatibility).
 * If all validations pass, the transfer is executed.
 * If any validation fails, a TransferRejectedEvent is emitted.
 * 
 * @example
 * ```typescript
 * class TransferValidationSystem extends BaseSystem {
 *   subscribedEvents = [TransferRequestEvent];
 *   
 *   handleEvent(event: TransferRequestEvent, executor: OperationExecutor) {
 *     const constraints = executor.getEntity(event.target.containerId)
 *       ?.getComponent(ContainerConstraintsComponent);
 *     
 *     if (constraints?.locked) {
 *       executor.dispatchEvent(new TransferRejectedEvent(event, ['container_locked']));
 *       return;
 *     }
 *     // ... more validation, then execute if valid
 *   }
 * }
 * ```
 */
@GameEvent({ networkable: true })
export class TransferRequestEvent extends BaseEvent {
  /** The item entity being transferred */
  @EventField() readonly itemId: EntityId;
  
  /** Source location (null = from world/ground) */
  @EventField() readonly source: TransferLocation | null;
  
  /** Target location */
  @EventField() readonly target: TransferLocation;

  constructor(
    itemId: EntityId,
    source: TransferLocation | null,
    target: TransferLocation,
    sourceEntityId?: EntityId,
  ) {
    super(sourceEntityId, false);
    this.itemId = itemId;
    this.source = source;
    this.target = target;
  }

  static Builder = class implements EventBuilder<TransferRequestEvent> {
    _itemId: EntityId = '';
    _source: TransferLocation | null = null;
    _target: TransferLocation = { containerId: '', slotId: '' };
    _sourceEntityId?: EntityId;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withItemId(data.itemId as EntityId)
        .withSource(data.source as TransferLocation | null)
        .withTarget(data.target as TransferLocation)
        .withSourceEntityId(data.sourceEntityId as EntityId);
    }

    withItemId(id: EntityId) { this._itemId = id; return this; }
    withSource(loc: TransferLocation | null) { this._source = loc; return this; }
    withTarget(loc: TransferLocation) { this._target = loc; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }
    
    build(): TransferRequestEvent {
      return new TransferRequestEvent(
        this._itemId,
        this._source,
        this._target,
        this._sourceEntityId,
      );
    }
  };
}

