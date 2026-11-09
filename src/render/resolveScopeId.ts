import { Entity } from '../core/Entity';
import { EntityId } from '../utils/EntityId';
import { RootScopeEntity } from '../core/RootScopeEntity';

/**
 * Resolve the scope ID for render command routing.
 */
export function resolveScopeId(entity: Entity): EntityId {
  try {
    return entity.getNearestScope().id;
  } catch {
    return RootScopeEntity.tryGetInstance()?.id ?? entity.id;
  }
}
