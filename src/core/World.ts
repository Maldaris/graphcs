import { Entity, EntityBuilder } from './Entity';
import { ISystem } from './System';
import { EntityId } from '../utils/EntityId';
import { Projection, ProjectionClass } from '../projections/Projection';
import { ComponentIndex } from '../projections/ComponentIndex';
import { BaseEvent } from '../utils/EventTypes';
import { OperationExecutor, SystemOperation, OperationContext, SERVER_CONTEXT } from './SystemOperation';
import { ClassEventEmitter } from '../network/events/NetworkEvents';
import { EntityCreatedEvent, EntityRemovedEvent, EntityMovedEvent } from './WorldEvents';
import { Scheduler } from './scheduler';
import { RootScopeEntity } from './RootScopeEntity';
import { ScopeEntity, type ProjectionRegistrationOptions } from './ScopeEntity';

/**
 * Central orchestrator — thin facade over RootScopeEntity (Yggdrasil root).
 * Maintains backward-compatible API while delegating scope mechanics to RootScopeEntity.
 */
export class World extends ClassEventEmitter {
  protected _rootScope: RootScopeEntity;
  protected _defaultContext: OperationContext = SERVER_CONTEXT;

  /** @internal Back-compat for ReplicatedWorld and subclasses. */
  protected _getRoot(): Entity {
    return this._rootScope;
  }

  /** @internal Back-compat for ReplicatedWorld and subclasses. */
  protected _getEntitiesMap(): Map<EntityId, Entity> {
    return this._rootScope.getEntitiesMap();
  }

  constructor() {
    super();

    this._rootScope = new RootScopeEntity();
    this._rootScope.bindLifecycleEmitter(this);

    Entity.setWorldEventDispatcher((event, sourceEntity) => {
      this.emitInstance(event.constructor as new (...args: unknown[]) => BaseEvent, event);
      let scope = sourceEntity?.getNearestScope() ?? this._rootScope;
      while (scope && !Entity.isScopeEntity(scope as unknown as Entity)) {
        scope = Entity.findNearestScopeEntity(scope as unknown as Entity) ?? this._rootScope;
      }
      scope.dispatchEvent(event);
    });
  }

  getRoot(): Entity {
    return this._rootScope;
  }

  getRootScope(): RootScopeEntity {
    return this._rootScope;
  }

  getEntities(): ReadonlyMap<EntityId, Entity> {
    return this._rootScope.getEntities();
  }

  getComponentIndex(): ComponentIndex {
    return this._rootScope.getComponentIndex();
  }

  getScheduler(): Scheduler {
    return this._rootScope.getScheduler();
  }

  getRuntime(): number {
    return this._rootScope.getRuntime();
  }

  getEntity(entityId: EntityId): Entity | undefined {
    return this._rootScope.getEntity(entityId);
  }

  createEntity(entity?: Entity): Entity {
    return this._rootScope.createEntity(entity);
  }

  registerSystem(system: ISystem): void {
    this._rootScope.registerSystem(system);
  }

  registerProjection<T extends Projection>(
    projection: T,
    options?: ProjectionRegistrationOptions,
  ): void {
    this._rootScope.registerProjection(projection, options);
  }

  getProjection<T extends Projection>(projectionClass: ProjectionClass<T>): T | undefined {
    return this._rootScope.getProjection(projectionClass);
  }

  updateProjectionsForEntities(entities: Entity[]): void {
    this._rootScope.updateProjectionsForEntities(entities);
  }

  dispatchEvent(event: BaseEvent): void {
    this.emitInstance(event.constructor as new (...args: unknown[]) => BaseEvent, event);

    const sourceEntity = event.sourceEntityId
      ? this._rootScope.getEntity(event.sourceEntityId)
      : undefined;

    if (sourceEntity) {
      const scopeOwner = Entity.resolveScopeOwner(sourceEntity);
      if (scopeOwner) {
        (scopeOwner as ScopeEntity).dispatchEvent(event);
      } else {
        this._rootScope.dispatchEvent(event);
      }
      return;
    }

    // World-level events (join/disconnect, etc.) reach root and all child scopes
    this._rootScope.dispatchEvent(event);
    for (const childScope of this._rootScope.getChildScopes()) {
      childScope.dispatchEvent(event);
    }
  }

  enqueueEvent(event: BaseEvent): void {
    this._rootScope.enqueueEvent(event);
  }

  queueOperation(operation: SystemOperation): void {
    this._rootScope.queueOperation(operation);
  }

  queueOperations(operations: SystemOperation[]): void {
    this._rootScope.queueOperations(operations);
  }

  registerEntity(entity: Entity, parent?: Entity): void {
    this._rootScope.registerEntity(entity, parent);
  }

  removeEntity(entityId: EntityId): Entity | undefined {
    return this._rootScope.removeEntity(entityId);
  }

  moveEntity(entityId: EntityId, newParentId: EntityId): boolean {
    return this._rootScope.moveEntity(entityId, newParentId);
  }

  clear(): void {
    this._rootScope.clear();
  }

  getSystems(): ISystem[] {
    return this._rootScope.getSystems();
  }

  getExecutor(): OperationExecutor {
    return this._rootScope.getExecutor();
  }

  createScopeEntity(parent?: Entity): ScopeEntity {
    return this.addScope(new ScopeEntity(undefined, ['scope']), parent);
  }

  /** Registers a constructed scope (a `ScopeEntity` subclass) under `parent`, default the root. */
  addScope<T extends ScopeEntity>(scope: T, parent?: Entity): T {
    this._rootScope.registerEntity(scope, parent ?? this._rootScope);
    scope.bindRoot(this._rootScope);
    return scope;
  }

  async update(dt: number): Promise<void> {
    await this._rootScope.update(dt);
  }

  static Builder = class WorldBuilder {
    public entityBuilders: ((world: World) => Entity)[] = [];
    public systems: ISystem[] = [];
    public entityReferences: Record<string, Entity> = {};

    withEntity(configFn: (builder: EntityBuilder) => void): this {
      const trackEntityAndChildren = (entity: Entity): void => {
        this.entityReferences[entity.id] = entity;
        for (const child of entity.children.values()) {
          this.entityReferences[child.id] = child;
          trackEntityAndChildren(child);
        }
      };

      this.entityBuilders.push((world: World) => {
        const builder = Entity.Builder.create();
        configFn(builder);

        const entity = builder.build();
        world.createEntity(entity);

        trackEntityAndChildren(entity);

        return entity;
      });

      return this;
    }

    withSystem(system: ISystem): this {
      this.systems.push(system);
      return this;
    }

    build(): { world: World; entities: Record<string, Entity> } {
      const world = new World();

      for (const system of this.systems) {
        world.registerSystem(system);
      }

      for (const builder of this.entityBuilders) {
        builder(world);
      }

      return {
        world,
        entities: this.entityReferences,
      };
    }
  };
}

export type WorldBuilder = InstanceType<typeof World.Builder>;

// Re-export lifecycle events used by World consumers
export { EntityCreatedEvent, EntityRemovedEvent, EntityMovedEvent };
