import { Entity } from './Entity';
import { ScopeEntity, type ProjectionRegistrationOptions } from './ScopeEntity';
import { EntityId, generateEntityId } from '../utils/EntityId';
import { Projection } from '../projections/Projection';
import { ComponentIndex } from '../projections/ComponentIndex';
import { ClassEventEmitter } from '../network/events/NetworkEvents';
import {
  EntityCreatedEvent,
  EntityRemovedEvent,
  EntityMovedEvent,
} from './WorldEvents';
import {
  OperationExecutor,
  EntityLifecycleManager,
} from './SystemOperation';
import { DefaultProjection } from '../projections/DefaultProjection';
import { BaseEvent } from '../utils/EventTypes';
import { Scheduler } from './scheduler';
import { RootScopeRegistry } from './RootScopeRegistry';

export type RegisteredProjection = {
  projection: Projection;
  global: boolean;
};

/**
 * Root scope — global entity index, lifecycle events, and Yggdrasil root.
 */
export class RootScopeEntity extends ScopeEntity implements EntityLifecycleManager {
  private _entities: Map<EntityId, Entity> = new Map();
  private _componentIndex: ComponentIndex;
  private _lifecycleEmitter: ClassEventEmitter | null = null;

  constructor(id?: EntityId) {
    super(id ?? generateEntityId(), ['rootScope']);
    this._entities.set(this.id, this);
    this.bindRoot(this);

    this._componentIndex = new ComponentIndex();
    this.registerProjection(this._componentIndex, { global: true });

    this._defaultProjection = new DefaultProjection(this);
    this.registerProjection(this._defaultProjection);

    this.addScopedEntity(this);
    RootScopeRegistry.setInstance(this);
  }

  static getInstance(): RootScopeEntity {
    return RootScopeRegistry.getInstance();
  }

  static tryGetInstance(): RootScopeEntity | null {
    return RootScopeRegistry.tryGetInstance();
  }

  static setInstance(scope: RootScopeEntity | null): void {
    RootScopeRegistry.setInstance(scope);
  }

  bindLifecycleEmitter(emitter: ClassEventEmitter): void {
    this._lifecycleEmitter = emitter;
  }

  /** Forward lifecycle events (e.g. ComponentRemovedEvent) to the bound World emitter. */
  emitLifecycle<E>(
    eventClass: new (...args: unknown[]) => E,
    ...args: unknown[]
  ): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this._lifecycleEmitter?.emit(eventClass as any, ...args);
  }

  getEntities(): ReadonlyMap<EntityId, Entity> {
    return this._entities;
  }

  getComponentIndex(): ComponentIndex {
    return this._componentIndex;
  }

  getGlobalProjections(): Iterable<RegisteredProjection> {
    return this._projections.values();
  }

  /** @internal Mutable entity map for replication and lifecycle management. */
  getEntitiesMap(): Map<EntityId, Entity> {
    return this._entities;
  }

  /** Root entity for EntityLifecycleManager compatibility. */
  getRoot(): Entity {
    return this;
  }

  getDefaultParent(): Entity {
    return this;
  }

  getScheduler(): Scheduler {
    return this._scheduler;
  }

  getRuntime(): number {
    return this._runtime;
  }

  getEntity(entityId: EntityId): Entity | undefined {
    return this._entities.get(entityId);
  }

  createEntity(entity?: Entity): Entity {
    const newEntity = entity ?? new Entity();
    this._entities.set(newEntity.id, newEntity);

    if (!newEntity.parent) {
      newEntity.setParent(this);
    }

    this.addScopedEntity(newEntity);
    return newEntity;
  }

  registerEntity(entity: Entity, parent?: Entity): void {
    const actualParent = parent ?? this;
    this._entities.set(entity.id, entity);
    entity.setParent(actualParent);
    this._lifecycleEmitter?.emit(EntityCreatedEvent, entity);
  }

  removeEntity(entityId: EntityId): Entity | undefined {
    const entity = this._entities.get(entityId);
    if (!entity) return undefined;

    const scopeOwner = Entity.resolveScopeOwner(entity);
    if (scopeOwner) {
      scopeOwner.removeScopedEntity(entityId);
    }

    if (entity.parent) {
      entity.parent.removeChild(entityId);
    }

    this._entities.delete(entityId);
    this._cancelOwnedCoroutines(entityId, this);
    this._lifecycleEmitter?.emit(EntityRemovedEvent, entityId, entity);
    return entity;
  }

  /** An entity can own coroutines in any scope it has passed through. */
  private _cancelOwnedCoroutines(entityId: EntityId, scope: ScopeEntity): void {
    scope.getScheduler().cancelAllFor(entityId);
    for (const child of scope.getChildScopes()) {
      this._cancelOwnedCoroutines(entityId, child);
    }
  }

  moveEntity(entityId: EntityId, newParentId: EntityId): boolean {
    const entity = this._entities.get(entityId);
    const newParent = this._entities.get(newParentId);

    if (!entity || !newParent) return false;

    const oldParentId = entity.parent?.id ?? null;

    if (entity.parent) {
      entity.parent.removeChild(entityId);
    }

    newParent.addChild(entity);

    if (entity instanceof ScopeEntity && entity.id !== this.id) {
      const oldParentScope = (Entity.findNearestScopeEntity(entity.parent) ?? this) as ScopeEntity;
      const newParentScope = (Entity.findNearestScopeEntity(newParent) ?? this) as ScopeEntity;
      if (oldParentScope.id !== newParentScope.id) {
        entity.handleScopeNestingChange(
          oldParentScope.id === entity.id ? null : oldParentScope,
          newParentScope,
        );
      }
    }

    this._lifecycleEmitter?.emit(EntityMovedEvent, entity, oldParentId, newParentId);
    return true;
  }

  clear(): void {
    const entityIdsToRemove: EntityId[] = [];
    for (const entityId of this._entities.keys()) {
      if (entityId !== this.id) {
        entityIdsToRemove.push(entityId);
      }
    }

    for (const entityId of entityIdsToRemove) {
      this.removeEntity(entityId);
    }

    this._pendingOperations = [];
    this._eventDispatcher.clear();
    this._scheduler.clear();
    this._childScopes.clear();
    this._scopedEntities.clear();
    this._scopedEntities.add(this.id);

    for (const { projection } of this._projections.values()) {
      projection.clear();
      projection.updateEntity(this);
    }
  }

  override registerProjection<T extends Projection>(
    projection: T,
    options: ProjectionRegistrationOptions = {},
  ): void {
    super.registerProjection(projection, options);
  }

  override getExecutor(): OperationExecutor {
    return new OperationExecutor(this, this._defaultContext);
  }

  enqueueEvent(event: BaseEvent): void {
    super.enqueueEvent(event);
  }

  override async update(dt: number): Promise<void> {
    await super.update(dt, this._entities);
  }
}
