import 'reflect-metadata';
import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { World } from '@src/core/World';
import { ReplicatedWorld } from '@src/core/ReplicatedWorld';
import { BaseSystem } from '@src/core/System';
import { SystemFrequency } from '@src/core/SystemFrequency';
import { DirtyFlag } from '@src/core/DirtyFlag';
import { Entity } from '@src/core/Entity';
import { ScopeEntity } from '@src/core/ScopeEntity';
import { EntityScopeTransferEvent } from '@src/core/ScopeEvents';
import { PositionComponent } from '@src/components/Position';
import { SpatialProjection } from '@src/projections/SpatialProjection';
import { BaseEvent, GameEvent, type EventClass } from '@src/utils/EventTypes';
import { StateChannel } from '@src/network/channels/StateChannel';
import { MessageFactory } from '@src/network/messages/factory';
import type { SerializedEntity } from '@src/core/ReplicatedWorld';
import { waitMs, type Coroutine } from '@src/core/scheduler';

@GameEvent()
class PingEvent extends BaseEvent {}

class RegionScope extends ScopeEntity {
  constructor(readonly label: string) {
    super(undefined, ['scope']);
  }
}

const TICK = 16.67;

function body(world: World, scope: Entity, id: string, x = 0, z = 0): Entity {
  const entity = new Entity(id);
  entity.addComponent(PositionComponent.Builder.create().withX(x).withY(0).withZ(z).build());
  world.registerEntity(entity, scope);
  entity.markDirty(DirtyFlag.ALL);
  return entity;
}

function walker(seen: string[]) {
  return new BaseSystem.Builder('walker')
    .withFrequency(SystemFrequency.EVERY_TICK)
    .withDirtyFlag(DirtyFlag.ALWAYS)
    .withExecute(async (entity: Entity) => { seen.push(entity.id); })
    .build();
}

function listener(seen: BaseEvent[], ...events: EventClass[]) {
  return new BaseSystem.Builder('listener')
    .withFrequency(SystemFrequency.EVERY_TICK)
    .withDirtyFlag(DirtyFlag.NONE)
    .withEventTypes(events)
    .withEventHandler(async event => { seen.push(event); })
    .build();
}

describe('Child scopes as regions', () => {
  let world: World;
  let a: RegionScope;
  let b: RegionScope;

  beforeEach(() => {
    world = new World();
    a = world.addScope(new RegionScope('a'));
    b = world.addScope(new RegionScope('b'));
  });

  it('cancels coroutines an entity owns in any scope when the entity is removed', async () => {
    const mover = body(world, a, 'mover');
    const log: string[] = [];
    function* hold(label: string): Coroutine {
      try {
        yield waitMs(1000);
        log.push(label);
      } finally {
        log.push(`${label}:end`);
      }
    }
    const ctx = { executor: world.getExecutor(), runtime: 0 };
    a.getScheduler().startFor(mover.id, PositionComponent, hold('in-a'), ctx);
    world.getRootScope().getScheduler().startFor(mover.id, PositionComponent, hold('in-root'), ctx);

    world.removeEntity(mover.id);
    await world.update(TICK);
    expect(log).to.have.members(['in-a:end', 'in-root:end']);
    expect(a.getScheduler().activeCoroutines).to.equal(0);
  });

  it('registers subclass scopes as child scopes of the root', () => {
    expect([...world.getRootScope().getChildScopes()]).to.have.members([a, b]);
    expect(a).to.be.instanceOf(RegionScope);
  });

  it('walks only the scope and its own entities', async () => {
    const seenA: string[] = [];
    const seenB: string[] = [];
    a.registerSystem(walker(seenA));
    b.registerSystem(walker(seenB));
    body(world, a, 'in-a');
    body(world, b, 'in-b');
    await world.update(TICK);
    expect(seenA).to.have.members([a.id, 'in-a']);
    expect(seenB).to.have.members([b.id, 'in-b']);
  });

  it('resolves projections from the scope of the executor', async () => {
    a.registerProjection(new SpatialProjection(PositionComponent, 4));
    b.registerProjection(new SpatialProjection(PositionComponent, 4));
    body(world, a, 'in-a', 1, 1);
    body(world, b, 'in-b', 1, 1);
    let found: string[] = [];
    a.registerSystem(new BaseSystem.Builder('query')
      .withFrequency(SystemFrequency.EVERY_TICK)
      .withDirtyFlag(DirtyFlag.NONE)
      .withEventTypes([PingEvent])
      .withEventHandler(async (_event, executor) => {
        found = [...(executor.getProjection(SpatialProjection)?.getEntitiesInRegion(1, 0, 1, 1) ?? [])];
      })
      .build());
    await world.update(TICK);
    world.dispatchEvent(new PingEvent());
    await world.update(TICK);
    expect(found).to.deep.equal(['in-a']);
  });

  it('broadcasts unscoped events to every child scope', async () => {
    const seenA: BaseEvent[] = [];
    const seenB: BaseEvent[] = [];
    a.registerSystem(listener(seenA, PingEvent));
    b.registerSystem(listener(seenB, PingEvent));
    world.dispatchEvent(new PingEvent());
    await world.update(TICK);
    expect(seenA).to.have.length(1);
    expect(seenB).to.have.length(1);
  });

  it('moves an entity and its children between scopes, re-indexing projections', async () => {
    const spatialA = new SpatialProjection(PositionComponent, 4);
    const spatialB = new SpatialProjection(PositionComponent, 4);
    a.registerProjection(spatialA);
    b.registerProjection(spatialB);
    const transfers: BaseEvent[] = [];
    b.registerSystem(listener(transfers, EntityScopeTransferEvent));
    const player = body(world, a, 'player', 2, 2);
    const held = new Entity('held');
    world.registerEntity(held, player);
    await world.update(TICK);
    expect(a.getScopedEntities().has('player')).to.equal(true);

    expect(world.moveEntity('player', b.id)).to.equal(true);
    await world.update(TICK);

    expect(player.getNearestScope().id).to.equal(b.id);
    expect(held.getNearestScope().id).to.equal(b.id);
    expect(a.getScopedEntities().has('player')).to.equal(false);
    expect(b.getScopedEntities().has('held')).to.equal(true);
    expect([...spatialA.getEntitiesInRegion(2, 0, 2, 1)]).to.not.include('player');
    expect([...spatialB.getEntitiesInRegion(2, 0, 2, 1)]).to.include('player');
    expect(transfers.some(e => e instanceof EntityScopeTransferEvent && e.entity.id === 'player')).to.equal(true);
  });

  it('replicates scope-parented entities with their scope to a ReplicatedWorld', () => {
    body(world, a, 'player', 2, 2);
    let sent: SerializedEntity[] = [];
    const channel = StateChannel.Builder.create()
      .withWorld(world)
      .withMessageFactory(new MessageFactory())
      .build();
    channel.setSendCallback((_client, json) => { sent = JSON.parse(json).payload.entities; });
    channel.sendWorldState('client');

    const replica = new ReplicatedWorld();
    replica.applyWorldState(sent);
    const player = replica.getEntity('player');
    expect(player).to.exist;
    expect(player!.parent?.id).to.equal(a.id);
    expect(replica.getEntity(a.id)).to.exist;
  });
});
