import { Entity } from '../../core/Entity';
import { DirtyFlag } from '../../core/DirtyFlag';
import { AffineTransformUtils } from '../../core/AffineTransform';
import { getScopeLocalTransform } from '../../components/ScopeBoundary';
import type { EntityId } from '../../utils/EntityId';
import type { IScopeRenderHost } from './IScopeRenderHost';

/**
 * Keeps backend scope containers aligned with entity scope boundaries.
 */
export class ScopeRenderTreeSync {
  private readonly registeredScopeIds = new Set<EntityId>();
  private readonly parentScopeById = new Map<EntityId, EntityId | undefined>();

  constructor(
    private readonly host: IScopeRenderHost,
    private readonly rootScopeId: EntityId,
  ) {}

  markRegistered(scopeId: EntityId): void {
    this.registeredScopeIds.add(scopeId);
    this.parentScopeById.set(scopeId, undefined);
  }

  reset(): void {
    for (const scopeId of this.registeredScopeIds) {
      if (scopeId !== this.rootScopeId) {
        this.host.removeScope(scopeId);
      }
    }

    this.registeredScopeIds.clear();
    this.parentScopeById.clear();
    this.registeredScopeIds.add(this.rootScopeId);
    this.parentScopeById.set(this.rootScopeId, undefined);
  }

  sync(entities: Iterable<Entity>): void {
    this.ensureRootScope();

    const seenThisSync = new Set<EntityId>();
    seenThisSync.add(this.rootScopeId);

    for (const entity of entities) {
      if (!Entity.isScopeBoundary(entity)) {
        continue;
      }

      seenThisSync.add(entity.id);

      const parentScopeId = entity.parent
        ? Entity.findNearestScopeEntity(entity.parent)?.id ?? this.rootScopeId
        : undefined;

      const wasRegistered = this.registeredScopeIds.has(entity.id);
      const previousParent = this.parentScopeById.get(entity.id);
      const parentChanged = wasRegistered && previousParent !== parentScopeId;

      if (!wasRegistered || parentChanged) {
        this.host.registerScope(entity.id, parentScopeId);
        this.registeredScopeIds.add(entity.id);
        this.parentScopeById.set(entity.id, parentScopeId);
        this.applyTransform(entity, true);
        continue;
      }

      if (entity.isDirty(DirtyFlag.SCOPE)) {
        this.applyTransform(entity, false);
      }
    }

    for (const scopeId of [...this.registeredScopeIds]) {
      if (!seenThisSync.has(scopeId) && scopeId !== this.rootScopeId) {
        this.host.removeScope(scopeId);
        this.registeredScopeIds.delete(scopeId);
        this.parentScopeById.delete(scopeId);
      }
    }
  }

  private ensureRootScope(): void {
    if (this.registeredScopeIds.has(this.rootScopeId)) {
      return;
    }

    this.host.registerScope(this.rootScopeId);
    this.registeredScopeIds.add(this.rootScopeId);
    this.parentScopeById.set(this.rootScopeId, undefined);
  }

  private applyTransform(entity: Entity, _force: boolean): void {
    if (!this.host.updateScopeTransform) {
      entity.clearDirty(DirtyFlag.SCOPE);
      return;
    }

    const transform = getScopeLocalTransform(entity);
    if (transform) {
      this.host.updateScopeTransform(
        entity.id,
        AffineTransformUtils.toTransform2D(transform),
      );
    }

    entity.clearDirty(DirtyFlag.SCOPE);
  }
}
