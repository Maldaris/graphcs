import { Entity } from './Entity';
import { ISystem } from './System';
import { EventDispatcher } from './EventDispatcher';
import { EntityId } from '../utils/EntityId';
import { Projection, ProjectionClass } from '../projections/Projection';
import { BaseEvent, EventClass, EventRegistry } from '../utils/EventTypes';
import {
  OperationExecutor,
  SystemOperation,
  OperationContext,
  SERVER_CONTEXT,
  EntityLifecycleManager,
} from './SystemOperation';
import { DefaultProjection } from '../projections/DefaultProjection';
import { SystemFrequency } from './SystemFrequency';
import { Scheduler, type CoroutineContext } from './scheduler';
import { AffineTransform, AffineTransformUtils } from './AffineTransform';
import type { RootScopeEntity } from './RootScopeEntity.ts';
import { DirtyFlag, isDirty } from './DirtyFlag';
import { EntityScopeTransferEvent, ScopeNestingChangedEvent, type ScopeTransferOptions } from './ScopeEvents';
import { PositionComponent } from '../components/Position';
import { ScopeBoundaryComponent } from '../components/ScopeBoundary';

export type ProjectionRegistrationOptions = {
  /** When true, projection indexes entities across all scopes (root only). */
  global?: boolean;
};

type RegisteredProjection = {
  projection: Projection;
  global: boolean;
};

/**
 * Scoped operation host — entity lifecycle from root, projections/events from scope.
 */
export class ScopedOperationHost implements EntityLifecycleManager {
  constructor(
    private readonly _root: RootScopeEntity,
    private readonly _scope: ScopeEntity,
  ) {}

  getEntities(): ReadonlyMap<EntityId, Entity> {
    return this._root.getEntities();
  }

  getRoot(): Entity {
    return this._root;
  }

  getDefaultParent(): Entity {
    return this._scope;
  }

  getScheduler(): Scheduler {
    return this._scope.getScheduler();
  }

  getRuntime(): number {
    return this._scope.getRuntime();
  }

  getEntity(entityId: EntityId): Entity | undefined {
    return this._root.getEntity(entityId);
  }

  registerEntity(entity: Entity, parent?: Entity): void {
    this._root.registerEntity(entity, parent);
  }

  removeEntity(entityId: EntityId): Entity | undefined {
    return this._root.removeEntity(entityId);
  }

  moveEntity(entityId: EntityId, newParentId: EntityId): boolean {
    return this._root.moveEntity(entityId, newParentId);
  }

  getProjection<T extends Projection>(projectionClass: ProjectionClass<T>): T | undefined {
    return this._scope.getProjection(projectionClass);
  }

  enqueueEvent(event: BaseEvent): void {
    this._scope.enqueueEvent(event);
  }

  emit<E>(eventClass: new (...args: unknown[]) => E, ...args: unknown[]): void {
    this._root.emitLifecycle(eventClass, ...args);
  }
}

/**
 * A scope boundary — owns systems, projections, and event dispatch for its subtree.
 */
export class ScopeEntity extends Entity {
  protected _systems: ISystem[] = [];
  protected _projections: Map<ProjectionClass, RegisteredProjection> = new Map();
  protected _eventDispatcher: EventDispatcher;
  protected _scheduler: Scheduler;
  protected _childScopes: Set<ScopeEntity> = new Set();
  protected _runtime = 0;
  protected _pendingOperations: SystemOperation[] = [];
  protected _systemFrequencyState: Map<number, {
    accumulator: number;
    lastExecutionTime: number;
  }> = new Map();
  protected _defaultProjection: DefaultProjection;
  protected _root: RootScopeEntity | null = null;
  protected _defaultContext: OperationContext = SERVER_CONTEXT;
  protected _scopedEntities: Set<EntityId> = new Set();
  protected _operationHost: ScopedOperationHost;

  constructor(id?: EntityId, typeHierarchy: string[] = ['scope']) {
    super(id, undefined, typeHierarchy);
    this._eventDispatcher = new EventDispatcher(new Map(), this);
    this._defaultProjection = new DefaultProjection(this);
    this._scheduler = new Scheduler(
      () => this._runtime,
      (event) => this.dispatchEvent(event),
    );
    this._operationHost = new ScopedOperationHost(this as unknown as RootScopeEntity, this);
    this.addComponent(ScopeBoundaryComponent.Builder.create().build());
  }

  /** @internal Bind to root scope after construction. */
  bindRoot(root: RootScopeEntity): void {
    this._root = root;
    this._operationHost = new ScopedOperationHost(root, this);
    this._eventDispatcher = new EventDispatcher(root.getEntities(), this);
    Entity.updateScopeCacheForSubtree(this);
  }

  getLocalTransform(): Readonly<AffineTransform> {
    return this.getScopeBoundaryComponent().localTransform;
  }

  setLocalTransform(transform: AffineTransform): void {
    const cloned = AffineTransformUtils.clone(transform);
    this.removeComponent(ScopeBoundaryComponent);
    this.addComponent(
      ScopeBoundaryComponent.Builder.create().withLocalTransform(cloned).build(),
    );
    this.markDirty(DirtyFlag.SCOPE);
  }

  private getScopeBoundaryComponent(): ScopeBoundaryComponent {
    const comp = this.getComponent(ScopeBoundaryComponent);
    if (!comp) {
      const created = ScopeBoundaryComponent.Builder.create().build();
      this.addComponent(created);
      return created;
    }
    return comp;
  }

  getChildScopes(): ReadonlySet<ScopeEntity> {
    return this._childScopes;
  }

  getScopedEntities(): ReadonlySet<EntityId> {
    return this._scopedEntities;
  }

  getScheduler(): Scheduler {
    return this._scheduler;
  }

  getRuntime(): number {
    return this._runtime;
  }

  getDefaultProjection(): DefaultProjection {
    return this._defaultProjection;
  }

  getParentScopeEntity(): ScopeEntity | null {
    if (this._root && this.id === this._root.id) {
      return null;
    }
    return Entity.findNearestScopeEntity(this.parent) as ScopeEntity | null;
  }

  getWorldTransform(): AffineTransform {
    const local = this.getLocalTransform();
    const parentScope = this.getParentScopeEntity();
    if (!parentScope) {
      return AffineTransformUtils.clone(local);
    }
    return AffineTransformUtils.compose(
      parentScope.getWorldTransform(),
      local,
    );
  }

  localToParent(point: { x: number; y: number }): { x: number; y: number } {
    return AffineTransformUtils.apply(this.getLocalTransform(), point);
  }

  parentToLocal(point: { x: number; y: number }): { x: number; y: number } {
    return AffineTransformUtils.apply(
      AffineTransformUtils.invert(this.getLocalTransform()),
      point,
    );
  }

  localToWorld(point: { x: number; y: number }): { x: number; y: number } {
    return AffineTransformUtils.apply(this.getWorldTransform(), point);
  }

  worldToLocal(point: { x: number; y: number }): { x: number; y: number } {
    const world = this.getWorldTransform();
    return AffineTransformUtils.apply(AffineTransformUtils.invert(world), point);
  }

  registerChildScope(scope: ScopeEntity): void {
    this._childScopes.add(scope);
  }

  unregisterChildScope(scope: ScopeEntity): void {
    this._childScopes.delete(scope);
  }

  registerSystem(system: ISystem): void {
    this._systems.push(system);
    this._systems.sort((a, b) => a.priority - b.priority);
    this._eventDispatcher.registerSystem(system);

    if (!this._systemFrequencyState.has(system.frequency)) {
      this._systemFrequencyState.set(system.frequency, {
        accumulator: 0,
        lastExecutionTime: 0,
      });
    }
  }

  registerProjection<T extends Projection>(
    projection: T,
    options: ProjectionRegistrationOptions = {},
  ): void {
    const projectionClass = projection.constructor as ProjectionClass<T>;
    const global = options.global ?? false;
    this._projections.set(projectionClass, { projection, global });

    const entities = this._root?.getEntities() ?? new Map();
    for (const entity of entities.values()) {
      if (this._shouldIndexEntity(projectionClass, entity, global)) {
        projection.updateEntity(entity);
      }
    }
  }

  getProjection<T extends Projection>(projectionClass: ProjectionClass<T>): T | undefined {
    const entry = this._projections.get(projectionClass);
    return entry?.projection as T | undefined;
  }

  getSystems(): ISystem[] {
    return [...this._systems];
  }

  getExecutor(): OperationExecutor {
    return new OperationExecutor(this._operationHost, this._defaultContext);
  }

  queueOperation(operation: SystemOperation): void {
    this._pendingOperations.push(operation);
  }

  queueOperations(operations: SystemOperation[]): void {
    this._pendingOperations.push(...operations);
  }

  dispatchEvent(event: BaseEvent): void {
    const eventClass = event.constructor as EventClass;
    const metadata = EventRegistry.getMetadata(eventClass);

    if (this._scheduler.handleEvent(event)) {
      return;
    }

    if (metadata?.immediate) {
      const executor = this.getExecutor();
      this._eventDispatcher.dispatchImmediate(event, executor)
        .then(() => executor.executeOperations())
        .then((dirtyEntities) => {
          this._markDirtyEntities(dirtyEntities);
        });
    } else {
      this._eventDispatcher.enqueue(event);
    }
  }

  enqueueEvent(event: BaseEvent): void {
    this._eventDispatcher.enqueue(event);
  }

  updateProjectionsForEntities(entities: Entity[]): void {
    for (const entity of entities) {
      this._updateEntityInProjections(entity);
    }
  }

  addScopedEntity(entity: Entity): void {
    if (this._scopedEntities.has(entity.id)) {
      return;
    }
    this._scopedEntities.add(entity.id);
    this._updateEntityInProjections(entity);
  }

  removeScopedEntity(entityId: EntityId): void {
    this._scopedEntities.delete(entityId);
    for (const { projection } of this._projections.values()) {
      projection.removeEntity(entityId);
    }
    if (this._root) {
      for (const { projection, global } of this._root.getGlobalProjections()) {
        if (global) {
          projection.removeEntity(entityId);
        }
      }
    }
  }

  transferEntity(
    entity: Entity,
    targetScope: ScopeEntity,
    options: ScopeTransferOptions = {},
  ): void {
    const oldScope = entity.getNearestScope() as ScopeEntity;
    if (oldScope.id === targetScope.id) {
      if (options.position) {
        this._setEntityPosition(entity, options.position);
      }
      return;
    }

    let position = options.position;
    if (!position) {
      const pos = entity.getComponent(PositionComponent);
      if (pos) {
        const worldPos = oldScope.localToWorld({ x: pos.x, y: pos.y });
        position = targetScope.worldToLocal(worldPos);
      }
    }

    if (position) {
      this._setEntityPosition(entity, position);
    }

    targetScope.addChild(entity);
    ScopeEntity.performEntityScopeTransfer(entity, oldScope, targetScope);
  }

  handleEntityScopeTransfer(
    entity: Entity,
    oldScope: ScopeEntity,
    newScope: ScopeEntity,
  ): void {
    ScopeEntity.performEntityScopeTransfer(entity, oldScope, newScope);
  }

  static performEntityScopeTransfer(
    entity: Entity,
    oldScope: ScopeEntity,
    newScope: ScopeEntity,
  ): void {
    const affected: Entity[] = [];
    const collect = (current: Entity): void => {
      affected.push(current);
      for (const child of current.children.values()) {
        if (Entity.isScopeEntity(child)) {
          continue;
        }
        collect(child);
      }
    };
    collect(entity);

    for (const affectedEntity of affected) {
      oldScope.removeScopedEntity(affectedEntity.id);
      newScope.addScopedEntity(affectedEntity);
      affectedEntity.setParentScope(newScope);
    }

    oldScope.dispatchEvent(new EntityScopeTransferEvent(entity, oldScope, newScope));
    if (oldScope.id !== newScope.id) {
      newScope.dispatchEvent(new EntityScopeTransferEvent(entity, oldScope, newScope));
    }
  }

  clearScopeEntities(): void {
    if (!this._root) return;

    const toRemove: EntityId[] = [];
    for (const entityId of this._scopedEntities) {
      if (entityId !== this.id) {
        toRemove.push(entityId);
      }
    }

    for (const childScope of [...this._childScopes]) {
      childScope.clearScopeEntities();
    }

    for (const entityId of toRemove) {
      this._root.removeEntity(entityId);
    }
  }

  async update(dt: number, entityLookup: Map<EntityId, Entity>): Promise<void> {
    this._runtime += dt;
    const tickExecutor = this.getExecutor();

    const coroutineContext: CoroutineContext = {
      executor: tickExecutor,
      runtime: this._runtime,
    };

    await this._processPendingOperations(tickExecutor);
    await this._processEvents(tickExecutor);
    this._scheduler.tick(coroutineContext);
    await this._applyExecutorOperations(tickExecutor, entityLookup);
    this._updateProjections();
    await this._executeSystems(dt, tickExecutor, entityLookup);

    for (const childScope of this._childScopes) {
      await childScope.update(dt, entityLookup);
    }
  }

  protected _shouldIndexEntity(
    _projectionClass: ProjectionClass,
    entity: Entity,
    global: boolean,
  ): boolean {
    if (global) {
      return true;
    }
    if (entity instanceof ScopeEntity && entity.id !== this.id) {
      return false;
    }
    return entity.getNearestScope().id === this.id;
  }

  protected _updateEntityInProjections(entity: Entity): void {
    for (const { projection, global } of this._projections.values()) {
      if (this._shouldIndexEntity(projection.constructor as ProjectionClass, entity, global)) {
        projection.updateEntity(entity);
      }
    }
    if (this._root) {
      for (const { projection, global } of this._root.getGlobalProjections()) {
        if (global) {
          projection.updateEntity(entity);
        }
      }
    }
  }

  protected _setEntityPosition(entity: Entity, position: { x: number; y: number }): void {
    const pos = entity.getComponent(PositionComponent);
    if (pos) {
      pos.x = position.x;
      pos.y = position.y;
      entity.markDirty(PositionComponent.dirtyFlag);
    }
  }

  protected _markDirtyEntities(dirtyEntities: Map<EntityId, number>): void {
    if (!this._root) return;
    for (const [entityId, flags] of dirtyEntities.entries()) {
      const entity = this._root.getEntity(entityId);
      if (entity) {
        entity.markDirty(flags);
        this._refreshProjections(entity, flags);
      }
    }
  }

  /**
   * Re-indexes an entity in the projections interested in `flags` as soon as an operation dirties it.
   * Dirty flags can be cleared (by network sync) before the next tick's projection scan would see them.
   */
  protected _refreshProjections(entity: Entity, flags: number): void {
    const scope = entity.getNearestScope();
    if (scope instanceof ScopeEntity && scope !== this) {
      scope._refreshProjections(entity, flags);
      return;
    }
    for (const { projection, global } of this._projections.values()) {
      if (isDirty(flags, projection.interestedFlags) && this._shouldIndexEntity(projection.constructor as ProjectionClass, entity, global)) {
        projection.updateEntity(entity);
      }
    }
    if (this._root) {
      for (const { projection, global } of this._root.getGlobalProjections()) {
        if (global && isDirty(flags, projection.interestedFlags)) {
          projection.updateEntity(entity);
        }
      }
    }
  }

  private async _processPendingOperations(executor: OperationExecutor): Promise<void> {
    if (this._pendingOperations.length === 0) {
      return;
    }
    for (const operation of this._pendingOperations) {
      executor.queueOperation(operation);
    }
    this._pendingOperations = [];
  }

  private async _processEvents(executor: OperationExecutor): Promise<void> {
    await this._eventDispatcher.processEvents(executor);
  }

  private async _applyExecutorOperations(
    executor: OperationExecutor,
    entityLookup: Map<EntityId, Entity>,
  ): Promise<void> {
    const dirtyEntities = await executor.executeOperations();
    for (const [entityId, flags] of dirtyEntities.entries()) {
      const entity = entityLookup.get(entityId);
      if (entity) {
        entity.markDirty(flags);
        this._refreshProjections(entity, flags);
      }
    }
  }

  private _updateProjections(): void {
    this._updateEntityProjections(this);
  }

  private _updateEntityProjections(entity: Entity): void {
    if (entity.dirtyFlags !== 0) {
      for (const { projection, global } of this._projections.values()) {
        if (entity.isDirty(projection.interestedFlags)) {
          if (this._shouldIndexEntity(projection.constructor as ProjectionClass, entity, global)) {
            projection.updateEntity(entity);
          }
        }
      }
      if (this._root) {
        for (const { projection, global } of this._root.getGlobalProjections()) {
          if (global && entity.isDirty(projection.interestedFlags)) {
            projection.updateEntity(entity);
          }
        }
      }
    }

    for (const child of entity.children.values()) {
      if (child instanceof ScopeEntity && child.id !== this.id) {
        continue;
      }
      this._updateEntityProjections(child);
    }
  }

  private async _executeSystems(
    dt: number,
    executor: OperationExecutor,
    entityLookup: Map<EntityId, Entity>,
  ): Promise<void> {
    const frequencies = Array.from(
      new Set<number>(this._systems.map((system) => system.frequency)),
    ).sort((a, b) => a - b);

    const executionSchedule: Array<{ time: number; frequency: number }> = [];

    for (const frequency of frequencies) {
      let frequencyState = this._systemFrequencyState.get(frequency);
      if (!frequencyState) {
        frequencyState = { accumulator: 0, lastExecutionTime: 0 };
        this._systemFrequencyState.set(frequency, frequencyState);
      }

      const systemInterval = SystemFrequency.getIntervalMs(frequency);
      const totalTimeAvailable = frequencyState.accumulator + dt;
      const executionCount = Math.floor(totalTimeAvailable / systemInterval);

      for (let i = 0; i < executionCount; i++) {
        executionSchedule.push({ time: i * systemInterval, frequency });
      }

      frequencyState.accumulator = totalTimeAvailable - executionCount * systemInterval;
    }

    executionSchedule.sort((a, b) => a.time - b.time);

    for (const { frequency } of executionSchedule) {
      await this._executeSystemsAtFrequency(
        frequency,
        SystemFrequency.getIntervalMs(frequency),
        executor,
        entityLookup,
      );
      const frequencyState = this._systemFrequencyState.get(frequency)!;
      frequencyState.lastExecutionTime = this._runtime;
    }
  }

  private async _executeSystemsAtFrequency(
    frequency: number,
    dtMs: number,
    executor: OperationExecutor,
    entityLookup: Map<EntityId, Entity>,
  ): Promise<void> {
    const systemsToExecute = this._systems.filter((system) => system.frequency === frequency);

    for (const system of systemsToExecute) {
      const projectionClass = system.preferredProjection;

      if (projectionClass && this._projections.has(projectionClass)) {
        await this._executeSystemWithProjection(
          system,
          this._projections.get(projectionClass)!.projection,
          dtMs,
          executor,
          entityLookup,
        );
      } else {
        await this._executeSystemWithProjection(
          system,
          this._defaultProjection,
          dtMs,
          executor,
          entityLookup,
        );
      }
    }

    await this._applyExecutorOperations(executor, entityLookup);
  }

  private async _executeSystemWithProjection(
    system: ISystem,
    projection: Projection,
    dt: number,
    operationExecutor: OperationExecutor,
    entityLookup: Map<EntityId, Entity>,
  ): Promise<void> {
    if (system.onTickStart) {
      system.onTickStart();
    }

    if (system.dirtyFlags !== DirtyFlag.NONE) {
      const entityWalk = projection.getEntityWalk(entityLookup, system.dirtyFlags);
      for (const result of entityWalk) {
        const entity = result.entity;
        if (entity && entity.getNearestScope().id === this.id) {
          await system.execute(entity, dt / 1000, operationExecutor);
        }
      }
    }

    if (system.afterExecute) {
      await system.afterExecute(operationExecutor);
    }
  }

  /** @internal Called when this scope is reparented under another scope entity. */
  handleScopeNestingChange(
    oldParentScope: ScopeEntity | null,
    newParentScope: ScopeEntity,
  ): void {
    if (oldParentScope) {
      oldParentScope.unregisterChildScope(this);
    }
    newParentScope.registerChildScope(this);
    this.dispatchEvent(new ScopeNestingChangedEvent(this, oldParentScope, newParentScope));
  }
}
