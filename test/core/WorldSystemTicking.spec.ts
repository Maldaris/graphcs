import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { World } from '@src/core/World';
import { BaseSystem, ISystem } from '@src/core/System';
import { SystemFrequency } from '@src/core/SystemFrequency';
import { DirtyFlag } from '@src/core/DirtyFlag';
import { Entity } from '@src/core/Entity';
import { OperationExecutor } from '@src/core/SystemOperation';

/**
 * Helper to create a system with execution tracking
 */
function createTrackingSystem(
    id: string, 
    frequency: number, 
    flags: DirtyFlag = DirtyFlag.ALWAYS
) {
  const executions: { entityId: string, dt: number, timestamp: number }[] = [];
  
  const system = new BaseSystem.Builder(id)
    .withFrequency(frequency)
    .withDirtyFlag(flags)
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    .withExecute(async (entity: Entity, dt: number, executor: OperationExecutor) => {
      executions.push({
        entityId: entity.id,
        dt,
        timestamp: Date.now()
      });
    })
    .build();
  
  return { system, executions };
}

describe('World System Ticking', () => {
  const BASE_TICK_RATE = 16.67; // 60Hz

  describe('EVERY_TICK system execution', () => {
    let world: World;
    let system: ISystem;
    let executions: { entityId: string, dt: number, timestamp: number }[];

    beforeEach(() => {
      const tracker = createTrackingSystem('test-system', SystemFrequency.EVERY_TICK);
      system = tracker.system;
      executions = tracker.executions;

      world = new World.Builder()
        .withSystem(system)
        .withEntity(entity => {
          entity.withId('test-entity');
          entity.markDirty(DirtyFlag.ALL);
        })
        .build()
        .world;
    });

    it('should execute exactly three times after three updates', async () => {
      // Act
      await world.update(BASE_TICK_RATE);
      await world.update(BASE_TICK_RATE);
      await world.update(BASE_TICK_RATE);
      
      // Assert
      const entityExecutions = executions.filter(e => e.entityId === world.getEntities().get('test-entity')?.id);
      expect(entityExecutions.length).to.equal(3);
    });
  });

  describe('System frequency execution', () => {
    describe('EVERY_TICK system', () => {
      let world: World;
      let everyTickTracker: ReturnType<typeof createTrackingSystem>;
      let highFreqTracker: ReturnType<typeof createTrackingSystem>;
      let normalFreqTracker: ReturnType<typeof createTrackingSystem>;

      beforeEach(() => {
        everyTickTracker = createTrackingSystem('every-tick', SystemFrequency.EVERY_TICK);
        highFreqTracker = createTrackingSystem('high-freq', SystemFrequency.HIGH);
        normalFreqTracker = createTrackingSystem('normal-freq', SystemFrequency.NORMAL);
        
        world = new World.Builder()
          .withSystem(everyTickTracker.system)
          .withSystem(highFreqTracker.system)
          .withSystem(normalFreqTracker.system)
          .withEntity(entity => {
            entity.markDirty(DirtyFlag.ALL);
          })
          .build()
          .world;
      });

      it('should execute more times than the total number of updates', async () => {
        // Act
        await world.update(BASE_TICK_RATE);
        
        const highFreqInterval = SystemFrequency.getIntervalMs(SystemFrequency.HIGH, BASE_TICK_RATE);
        const normalFreqInterval = SystemFrequency.getIntervalMs(SystemFrequency.NORMAL, BASE_TICK_RATE);
        
        const updatesForHigh = Math.ceil(highFreqInterval / BASE_TICK_RATE);
        for (let i = 0; i < updatesForHigh; i++) {
          await world.update(BASE_TICK_RATE);
        }
        
        const updatesForNormal = Math.ceil(normalFreqInterval / BASE_TICK_RATE) - updatesForHigh;
        for (let i = 0; i < updatesForNormal; i++) {
          await world.update(BASE_TICK_RATE);
        }
        
        // Assert
        expect(everyTickTracker.executions.length).to.be.greaterThan(updatesForHigh + updatesForNormal + 1);
      });
    });

    describe('HIGH frequency system', () => {
      let world: World;
      let highFreqTracker: ReturnType<typeof createTrackingSystem>;

      beforeEach(() => {
        highFreqTracker = createTrackingSystem('high-freq', SystemFrequency.HIGH);
        
        world = new World.Builder()
          .withSystem(highFreqTracker.system)
          .withEntity(entity => {
            entity.markDirty(DirtyFlag.ALL);
          })
          .build()
          .world;
      });

      it('should execute at least twice', async () => {
        // Act
        await world.update(BASE_TICK_RATE);
        
        const highFreqInterval = SystemFrequency.getIntervalMs(SystemFrequency.HIGH, BASE_TICK_RATE);
        const updatesForHigh = Math.ceil(highFreqInterval / BASE_TICK_RATE);
        for (let i = 0; i < updatesForHigh; i++) {
          await world.update(BASE_TICK_RATE);
        }
        
        // Assert
        expect(highFreqTracker.executions.length).to.be.at.least(2);
      });
    });

    describe('NORMAL frequency system', () => {
      let world: World;
      let normalFreqTracker: ReturnType<typeof createTrackingSystem>;

      beforeEach(() => {
        normalFreqTracker = createTrackingSystem('normal-freq', SystemFrequency.NORMAL);
        
        world = new World.Builder()
          .withSystem(normalFreqTracker.system)
          .withEntity(entity => {
            entity.markDirty(DirtyFlag.ALL);
          })
          .build()
          .world;
      });

      it('should execute at least twice', async () => {
        // Act
        await world.update(BASE_TICK_RATE);
        
        const normalFreqInterval = SystemFrequency.getIntervalMs(SystemFrequency.NORMAL, BASE_TICK_RATE);
        const updatesForNormal = Math.ceil(normalFreqInterval / BASE_TICK_RATE);
        for (let i = 0; i < updatesForNormal; i++) {
          await world.update(BASE_TICK_RATE);
        }
        
        // Assert
        expect(normalFreqTracker.executions.length).to.be.at.least(2);
      });
    });
  });

  describe('Dirty flag handling', () => {
    let world: World;
    let system: ISystem;
    let executions: { entityId: string, dt: number, timestamp: number }[];
    let entities: Record<string, Entity>;

    beforeEach(() => {
      const tracker = createTrackingSystem(
        'test-system', 
        SystemFrequency.EVERY_TICK, 
        DirtyFlag.POSITION
      );
      system = tracker.system;
      executions = tracker.executions;

      const result = new World.Builder()
        .withSystem(system)
        .withEntity(entity => {
          entity.withId('clean');
        })
        .withEntity(entity => {
          entity.withId('dirty');
          entity.markDirty(DirtyFlag.POSITION);
        })
        .withEntity(entity => {
          entity.withId('wrong-flag');
          entity.markDirty(DirtyFlag.STRUCTURE);
        })
        .build();
      
      world = result.world;
      entities = result.entities;
    });

    it('should only process one entity with matching dirty flag', async () => {
      // Act
      await world.update(BASE_TICK_RATE);
      
      // Assert
      expect(executions.length).to.equal(1);
    });

    it('should process the entity with the matching dirty flag', async () => {
      // Act
      await world.update(BASE_TICK_RATE);
      
      // Assert
      expect(executions[0].entityId).to.equal(entities['dirty'].id);
    });
  });

  describe('NONE dirty flag', () => {
    it('should never walk entities but still run afterExecute', async () => {
      let executed = 0;
      let after = 0;
      class EventOnlySystem extends BaseSystem {
        constructor() {
          super('event-only', 0, SystemFrequency.EVERY_TICK, DirtyFlag.NONE);
        }
        async execute(): Promise<void> {
          executed++;
        }
        async afterExecute(): Promise<void> {
          after++;
        }
      }
      const { world } = new World.Builder()
        .withSystem(new EventOnlySystem())
        .withEntity(entity => {
          entity.markDirty(DirtyFlag.ALL);
        })
        .build();

      await world.update(BASE_TICK_RATE * 3);

      expect(executed).to.equal(0);
      expect(after).to.equal(3);
    });
  });

  describe('Nested entity handling', () => {
    let world: World;
    let system: ISystem;
    let executions: { entityId: string, dt: number, timestamp: number }[];
    let entities: Record<string, Entity>;

    beforeEach(() => {
      const tracker = createTrackingSystem('test-system', SystemFrequency.EVERY_TICK);
      system = tracker.system;
      executions = tracker.executions;

      const result = new World.Builder()
        .withSystem(system)
        .withEntity(parent => {
          parent.withId('parent');
          
          parent.withChild(child => {
            child.withId('child');
            child.markDirty(DirtyFlag.ALL);
          });
        })
        .build();
      
      world = result.world;
      entities = result.entities;
    });

    it('should process exactly three entities', async () => {
      // Act
      await world.update(BASE_TICK_RATE);
      
      // Assert
      expect(executions.length).to.equal(3);
    });

    it('should process the root entity', async () => {
      // Act
      await world.update(BASE_TICK_RATE);
      
      // Assert
      const processedIds = executions.map(e => e.entityId);
      expect(processedIds).to.include(world.getRoot().id);
    });

    it('should process the parent entity', async () => {
      // Act
      await world.update(BASE_TICK_RATE);
      
      // Assert
      const processedIds = executions.map(e => e.entityId);
      expect(processedIds).to.include(entities['parent'].id);
    });

    it('should process the child entity', async () => {
      // Act
      await world.update(BASE_TICK_RATE);
      
      // Assert
      const processedIds = executions.map(e => e.entityId);
      expect(processedIds).to.include(entities['child'].id);
    });
  });

  describe('System frequency intervals', () => {
    it('should calculate EVERY_TICK interval correctly', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.EVERY_TICK, BASE_TICK_RATE))
        .to.equal(BASE_TICK_RATE);
    });

    it('should calculate HIGH frequency interval correctly', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.HIGH, BASE_TICK_RATE))
        .to.equal(BASE_TICK_RATE * 2);
    });

    it('should calculate NORMAL frequency interval correctly', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.NORMAL, BASE_TICK_RATE))
        .to.equal(BASE_TICK_RATE * 4);
    });

    it('should calculate LOW frequency interval correctly', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.LOW, BASE_TICK_RATE))
        .to.equal(BASE_TICK_RATE * 8);
    });

    it('should calculate VERY_LOW frequency interval correctly', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.VERY_LOW, BASE_TICK_RATE))
        .to.equal(BASE_TICK_RATE * 16);
    });
  });

  describe('Processing lag catch-up scenarios', () => {
    let world: World;
    let everyTickTracker: ReturnType<typeof createTrackingSystem>;
    let highFreqTracker: ReturnType<typeof createTrackingSystem>;
    let normalFreqTracker: ReturnType<typeof createTrackingSystem>;
    let lowFreqTracker: ReturnType<typeof createTrackingSystem>;
    let testEntity: Entity;

    beforeEach(() => {
      everyTickTracker = createTrackingSystem('every-tick', SystemFrequency.EVERY_TICK);
      highFreqTracker = createTrackingSystem('high-freq', SystemFrequency.HIGH);
      normalFreqTracker = createTrackingSystem('normal-freq', SystemFrequency.NORMAL);
      lowFreqTracker = createTrackingSystem('low-freq', SystemFrequency.LOW);
      
      const result = new World.Builder()
        .withSystem(everyTickTracker.system)
        .withSystem(highFreqTracker.system)
        .withSystem(normalFreqTracker.system)
        .withSystem(lowFreqTracker.system)
        .withEntity(entity => {
          entity.withId('test-entity');
          entity.markDirty(DirtyFlag.ALL);
        })
        .build();
        
      world = result.world;
      testEntity = result.entities['test-entity'];
    });

    describe('Large delta time (6 frames worth)', () => {
      const LARGE_DT = BASE_TICK_RATE * 6; // 6 frames worth of time

      it('should execute EVERY_TICK system 6 times', async () => {
        // Act
        await world.update(LARGE_DT);
        
        // Assert - filter executions for our test entity only
        const entityExecutions = everyTickTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(6);
      });

      it('should execute HIGH frequency system 3 times', async () => {
        // Act
        await world.update(LARGE_DT);
        
        // Assert - HIGH runs every 2 ticks, so 6/2 = 3 times
        const entityExecutions = highFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(3);
      });

      it('should execute NORMAL frequency system 1 time', async () => {
        // Act
        await world.update(LARGE_DT);
        
        // Assert - NORMAL runs every 4 ticks, so 6/4 = 1 time (with remainder)
        const entityExecutions = normalFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(1);
      });

      it('should execute LOW frequency system 0 times', async () => {
        // Act
        await world.update(LARGE_DT);
        
        // Assert - LOW runs every 8 ticks, so 6/8 = 0 times
        const entityExecutions = lowFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(0);
      });
    });

    describe('Very large delta time (20 frames worth)', () => {
      const VERY_LARGE_DT = BASE_TICK_RATE * 20; // 20 frames worth of time

      it('should execute EVERY_TICK system 20 times', async () => {
        // Act
        await world.update(VERY_LARGE_DT);
        
        // Assert
        const entityExecutions = everyTickTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(20);
      });

      it('should execute HIGH frequency system 10 times', async () => {
        // Act
        await world.update(VERY_LARGE_DT);
        
        // Assert - HIGH runs every 2 ticks, so 20/2 = 10 times
        const entityExecutions = highFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(10);
      });

      it('should execute NORMAL frequency system 5 times', async () => {
        // Act
        await world.update(VERY_LARGE_DT);
        
        // Assert - NORMAL runs every 4 ticks, so 20/4 = 5 times
        const entityExecutions = normalFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(5);
      });

      it('should execute LOW frequency system 2 times', async () => {
        // Act
        await world.update(VERY_LARGE_DT);
        
        // Assert - LOW runs every 8 ticks, so 20/8 = 2 times (with remainder)
        const entityExecutions = lowFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(entityExecutions.length).to.equal(2);
      });
    });

    describe('Fractional accumulation preservation', () => {
      it('should preserve fractional time across multiple updates', async () => {
        // Setup: HIGH frequency needs 33.33ms intervals
        // Update 1: 20ms (not enough for HIGH to execute)
        await world.update(20);
        const executions1 = highFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(executions1.length).to.equal(0);
        
        // Update 2: Another 20ms (total 40ms, enough for 1 execution with remainder)
        await world.update(20);
        const executions2 = highFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(executions2.length).to.equal(1);
        
        // Update 3: Another 20ms (total would be 60ms, but we executed once at 33.33ms)
        // So we have ~6.67ms + 20ms = ~26.67ms, still not enough for another execution
        await world.update(20);
        const executions3 = highFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(executions3.length).to.equal(1);
        
        // Update 4: Another 10ms (total ~36.67ms, enough for 1 more execution)
        await world.update(10);
        const executions4 = highFreqTracker.executions.filter(e => e.entityId === testEntity.id);
        expect(executions4.length).to.equal(2);
      });
    });
  });
}); 