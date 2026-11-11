import { describe, it } from 'mocha';
import { expect } from 'chai';
import { World } from '@src/core/World';
import { BaseSystem } from '@src/core/System';
import { SystemFrequency } from '@src/core/SystemFrequency';
import { DirtyFlag } from '@src/core/DirtyFlag';
import { Entity } from '@src/core/Entity';
import { OperationExecutor, OperationFactory } from '@src/core/SystemOperation';
import { PositionComponent } from '@src/components/Position';
import { SpatialProjection } from '@src/projections/SpatialProjection';

/** What a network sync does between ticks. */
function clearAllDirty(world: World): void {
  for (const entity of world.getEntities().values()) entity.clearDirty(DirtyFlag.ALL);
}

describe('Projection refresh', () => {
  it('re-indexes a position a system moved even when dirty flags are cleared before the next tick', async () => {
    const world = new World();
    const spatial = new SpatialProjection(PositionComponent, 4);
    world.registerProjection(spatial);
    const mover = new Entity('mover');
    mover.addComponent(new PositionComponent(0, 0, 0));
    world.createEntity(mover);
    let moved = false;
    world.registerSystem(new BaseSystem.Builder('move')
      .withFrequency(SystemFrequency.EVERY_TICK)
      .withDirtyFlag(DirtyFlag.ALWAYS)
      .withExecute(async (entity: Entity, _dt: number, executor: OperationExecutor) => {
        if (moved || entity.id !== 'mover') return;
        moved = true;
        executor.queueOperation(OperationFactory.updateComponent(entity.id, PositionComponent, draft => { draft.x = 20; }, PositionComponent.dirtyFlag));
      })
      .build());

    await world.update(16.67);
    clearAllDirty(world);
    await world.update(16.67);

    expect(mover.getComponent(PositionComponent)!.x).to.equal(20);
    expect(spatial.getEntitiesAt(20, 0, 0).has('mover')).to.equal(true);
    expect(spatial.getEntitiesAt(0, 0, 0).has('mover')).to.equal(false);
  });
});
