import { BaseEvent, GameEvent } from '../utils/EventTypes';
import { Entity } from './Entity';
import type { ScopeEntity } from './ScopeEntity.ts';

/**
 * Event emitted when an entity crosses a scope boundary.
 */
@GameEvent()
export class EntityScopeTransferEvent extends BaseEvent {
  constructor(
    public readonly entity: Entity,
    public readonly oldScope: ScopeEntity,
    public readonly newScope: ScopeEntity,
  ) {
    super(undefined, false);
  }
}

/**
 * Event emitted when a scope entity is reparented under another scope.
 */
@GameEvent()
export class ScopeNestingChangedEvent extends BaseEvent {
  constructor(
    public readonly scope: ScopeEntity,
    public readonly oldParentScope: ScopeEntity | null,
    public readonly newParentScope: ScopeEntity,
  ) {
    super(undefined, false);
  }
}

export type ScopeTransferOptions = {
  position?: { x: number; y: number };
  preserveChildren?: boolean;
};
