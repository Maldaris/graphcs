import 'reflect-metadata';
import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { World } from '../../../src/core/World';
import { Entity } from '../../../src/core/Entity';
import { PositionComponent } from '../../../src/components/Position';
import { ClientRefComponent } from '../../../src/components/ClientRef';
import { SpatialVisibilityFilter } from '../../../src/network/visibility/SpatialVisibilityFilter';

describe('SpatialVisibilityFilter slotted inventory', () => {
  let world: World;
  let filter: SpatialVisibilityFilter;

  beforeEach(() => {
    world = new World();
    filter = SpatialVisibilityFilter.Builder.create()
      .withWorld(world)
      .withViewportWidth(800)
      .withViewportHeight(600)
      .withBufferSize(50)
      .withZoom(1)
      .build();
  });

  it('treats slotted inventory items as visible to owning client even with stale position', () => {
    const player = new Entity();
    player.addComponent(
      ClientRefComponent.Builder.create().withClientId('client-1').withLabel('Player').build(),
    );
    player.addComponent(PositionComponent.Builder.create().withX(500).withY(500).build());
    player.registerSlot('leftHand');
    world.createEntity(player);

    const pickaxe = new Entity();
    pickaxe.addComponent(PositionComponent.Builder.create().withX(0).withY(0).build());
    world.createEntity(pickaxe);
    player.setChildInSlot('leftHand', pickaxe);

    expect(filter.isEntityVisibleToClient(pickaxe.id, 'client-1')).to.equal(true);

    const filtered = filter.filterEntitiesForClient(
      new Map([[pickaxe.id, pickaxe], [player.id, player]]),
      'client-1',
    );

    expect(filtered.has(pickaxe.id)).to.equal(true);
  });
});
