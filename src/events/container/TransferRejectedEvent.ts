import { BaseEvent, GameEvent, EventField, EventBuilder } from '../../utils/EventTypes';
import { EntityId } from '../../utils/EntityId';
import { TransferLocation } from './TransferRequestEvent';

/**
 * Reasons why a transfer was rejected.
 */
export type TransferRejectionReason = 
  | 'exceeds_volume'
  | 'exceeds_weight'
  | 'slot_occupied'
  | 'incompatible_slot_type'
  | 'container_locked'
  | 'insufficient_permissions'
  | 'item_not_found'
  | 'container_not_found'
  | 'slot_not_registered';

/**
 * Event indicating a proposed transfer was rejected.
 * Contains the original request details and rejection reasons.
 * 
 * Emitted by validation systems when a TransferRequestEvent fails checks.
 * UI systems can listen to provide feedback to the user.
 * 
 * @example
 * ```typescript
 * class InventoryUISystem extends BaseSystem {
 *   subscribedEvents = [TransferRejectedEvent];
 *   
 *   handleEvent(event: TransferRejectedEvent) {
 *     // Show error message to user
 *     console.log('Transfer failed:', event.reasons.join(', '));
 *   }
 * }
 * ```
 */
@GameEvent({ networkable: true })
export class TransferRejectedEvent extends BaseEvent {
  /** The item that failed to transfer */
  @EventField() readonly itemId: EntityId;
  
  /** Source that was attempted */
  @EventField() readonly source: TransferLocation | null;
  
  /** Target that was attempted */
  @EventField() readonly target: TransferLocation;
  
  /** Reasons for rejection */
  @EventField() readonly reasons: TransferRejectionReason[];

  constructor(
    itemId: EntityId,
    source: TransferLocation | null,
    target: TransferLocation,
    reasons: TransferRejectionReason[],
    sourceEntityId?: EntityId,
  ) {
    super(sourceEntityId, false);
    this.itemId = itemId;
    this.source = source;
    this.target = target;
    this.reasons = reasons;
  }

  static Builder = class implements EventBuilder<TransferRejectedEvent> {
    _itemId: EntityId = '';
    _source: TransferLocation | null = null;
    _target: TransferLocation = { containerId: '', slotId: '' };
    _reasons: TransferRejectionReason[] = [];
    _sourceEntityId?: EntityId;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withItemId(data.itemId as EntityId)
        .withSource(data.source as TransferLocation | null)
        .withTarget(data.target as TransferLocation)
        .withReasons(data.reasons as TransferRejectionReason[])
        .withSourceEntityId(data.sourceEntityId as EntityId);
    }

    withItemId(id: EntityId) { this._itemId = id; return this; }
    withSource(loc: TransferLocation | null) { this._source = loc; return this; }
    withTarget(loc: TransferLocation) { this._target = loc; return this; }
    withReasons(r: TransferRejectionReason[]) { this._reasons = r; return this; }
    withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }
    
    build(): TransferRejectedEvent {
      return new TransferRejectedEvent(
        this._itemId,
        this._source,
        this._target,
        this._reasons,
        this._sourceEntityId,
      );
    }
  };
}

