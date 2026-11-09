import 'reflect-metadata';
import { describe, it, beforeEach, afterEach } from 'mocha';
import { expect } from 'chai';
import { Entity } from '../../../src/core/Entity';
import { World } from '../../../src/core/World';
import { DirtyFlag } from '../../../src/core/DirtyFlag';
import { ScopeBoundaryComponent } from '../../../src/components/ScopeBoundary';
import { ScopeRenderTreeSync } from '../../../src/render/scope/ScopeRenderTreeSync';
import type { IScopeRenderHost } from '../../../src/render/scope/IScopeRenderHost';
import type { EntityId } from '../../../src/utils/EntityId';
import type { Transform2D } from '../../../src/render/types';

type HostCall =
  | { kind: 'register'; scopeId: EntityId; parentScopeId?: EntityId }
  | { kind: 'remove'; scopeId: EntityId }
  | { kind: 'transform'; scopeId: EntityId; transform: Transform2D };

function createMockHost(): IScopeRenderHost & { calls: HostCall[] } {
  const calls: HostCall[] = [];
  return {
    calls,
    registerScope(scopeId, parentScopeId) {
      calls.push({ kind: 'register', scopeId, parentScopeId });
    },
    removeScope(scopeId) {
      calls.push({ kind: 'remove', scopeId });
    },
    updateScopeTransform(scopeId, transform) {
      calls.push({ kind: 'transform', scopeId, transform: { ...transform } });
    },
  };
}

describe('ScopeRenderTreeSync', () => {
  let world: World;
  let rootId: EntityId;
  let host: ReturnType<typeof createMockHost>;
  let sync: ScopeRenderTreeSync;

  beforeEach(() => {
    world = new World();
    rootId = world.getRootScope().id;
    host = createMockHost();
    sync = new ScopeRenderTreeSync(host, rootId);
    sync.markRegistered(rootId);
  });

  afterEach(() => {
    Entity.setWorldEventDispatcher(null);
  });

  it('registers root before child scopes', () => {
    const mapScope = world.createScopeEntity(world.getRootScope());

    sync.sync(world.getRootScope().getEntities().values());

    const registerCalls = host.calls.filter((c) => c.kind === 'register');
    expect(registerCalls.some((c) => c.scopeId === mapScope.id)).to.be.true;
    expect(registerCalls.find((c) => c.scopeId === mapScope.id)?.parentScopeId).to.equal(rootId);
  });

  it('removes despawned scope containers but preserves root', () => {
    const mapScope = world.createScopeEntity(world.getRootScope());
    sync.sync(world.getRootScope().getEntities().values());
    host.calls.length = 0;

    world.removeEntity(mapScope.id);
    sync.sync(world.getRootScope().getEntities().values());

    expect(host.calls.some((c) => c.kind === 'remove' && c.scopeId === mapScope.id)).to.be.true;
    expect(host.calls.some((c) => c.kind === 'remove' && c.scopeId === rootId)).to.be.false;
  });

  it('updates transform when DirtyFlag.SCOPE is set', () => {
    const mapScope = world.createScopeEntity(world.getRootScope());
    sync.sync(world.getRootScope().getEntities().values());
    host.calls.length = 0;

    mapScope.setLocalTransform({ x: 10, y: 20, rotation: 0, scaleX: 1, scaleY: 1 });
    sync.sync(world.getRootScope().getEntities().values());

    const transformCall = host.calls.find(
      (c) => c.kind === 'transform' && c.scopeId === mapScope.id,
    );
    expect(transformCall).to.exist;
    if (transformCall?.kind === 'transform') {
      expect(transformCall.transform.translateX).to.equal(10);
      expect(transformCall.transform.translateY).to.equal(20);
    }
    expect(mapScope.isDirty(DirtyFlag.SCOPE)).to.be.false;
  });

  it('discovers replicated plain entities with ScopeBoundaryComponent', () => {
    const replicatedScope = new Entity();
    replicatedScope.addComponent(ScopeBoundaryComponent.Builder.create().build());
    world.createEntity(replicatedScope);

    sync.sync(world.getRootScope().getEntities().values());

    expect(host.calls.some((c) => c.kind === 'register' && c.scopeId === replicatedScope.id)).to
      .be.true;
  });

  it('reset clears non-root registrations', () => {
    const mapScope = world.createScopeEntity(world.getRootScope());
    sync.sync(world.getRootScope().getEntities().values());
    host.calls.length = 0;

    sync.reset();
    sync.sync(world.getRootScope().getEntities().values());

    expect(host.calls.some((c) => c.kind === 'register' && c.scopeId === mapScope.id)).to.be.true;
    expect(host.calls.some((c) => c.kind === 'remove' && c.scopeId === mapScope.id)).to.be.true;
  });
});

describe('ScopeBoundaryComponent discovery', () => {
  it('findNearestScopeEntity resolves plain entity with ScopeBoundaryComponent', () => {
    const world = new World();
    const mapScope = world.createScopeEntity(world.getRootScope());
    const child = new Entity();
    mapScope.addChild(child);

    expect(Entity.isScopeBoundary(mapScope)).to.be.true;
    expect(Entity.findNearestScopeEntity(child)?.id).to.equal(mapScope.id);
  });

  it('findNearestScopeEntity resolves replicated-style scope without typeHierarchy', () => {
    const replicatedScope = new Entity();
    replicatedScope.addComponent(ScopeBoundaryComponent.Builder.create().build());
    const child = new Entity();
    replicatedScope.addChild(child);

    expect(Entity.isScopeEntity(replicatedScope)).to.be.false;
    expect(Entity.isScopeBoundary(replicatedScope)).to.be.true;
    expect(Entity.findNearestScopeEntity(child)?.id).to.equal(replicatedScope.id);
  });

  it('removeEntity works for entities parented under replicated ScopeBoundaryComponent scope', () => {
    const world = new World();
    const replicatedScope = new Entity();
    replicatedScope.addComponent(ScopeBoundaryComponent.Builder.create().build());
    world.createEntity(replicatedScope);

    const rock = new Entity();
    world.createEntity(rock);
    rock.setParent(replicatedScope);

    expect(() => world.removeEntity(rock.id)).to.not.throw();
    expect(world.getEntity(rock.id)).to.be.undefined;
  });

  it('resolveScopeOwner falls through ScopeBoundaryComponent to root', () => {
    const world = new World();
    const replicatedScope = new Entity();
    replicatedScope.addComponent(ScopeBoundaryComponent.Builder.create().build());
    world.createEntity(replicatedScope);

    const child = new Entity();
    world.createEntity(child);
    child.setParent(replicatedScope);

    expect(Entity.resolveScopeOwner(child)!.id).to.equal(world.getRootScope().id);
  });
});
