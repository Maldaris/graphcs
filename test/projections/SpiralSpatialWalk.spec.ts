import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { Entity } from '@src/core/Entity';
import { DirtyFlag } from '@src/core/DirtyFlag';
import { EntityId } from '@src/utils/EntityId';
import { SpiralSpatialWalk, Coordinate3D } from '@src/projections/walks/SpatialWalk';  
import { PositionComponent } from '@src/components/Position';

describe('SpiralSpatialWalk', () => {
  let entityLookup: Map<EntityId, Entity>;
  let grid: Map<string, Set<EntityId>>;
  const cellSize = 10;

  beforeEach(() => {
    entityLookup = new Map();
    grid = new Map();
  });

  function createEntity(id: string, x: number, y: number, z: number = 0, dirtyFlags: DirtyFlag = DirtyFlag.ALWAYS): Entity {
    const entity = new Entity(id);
    entity.addComponent(new PositionComponent(x, y, z));
    
    // Clear all dirty flags first, then set only the specific flag we want
    entity.clearDirty(DirtyFlag.ALL);
    if (dirtyFlags !== DirtyFlag.NONE) {
      entity.markDirty(dirtyFlags);
    }
    
    // Add to lookup
    entityLookup.set(id, entity);
    
    // Add to grid
    const cellX = Math.floor(x / cellSize);
    const cellY = Math.floor(y / cellSize);
    const cellZ = Math.floor(z / cellSize);
    const cellKey = `${cellX},${cellY},${cellZ}`;
    
    if (!grid.has(cellKey)) {
      grid.set(cellKey, new Set());
    }
    grid.get(cellKey)!.add(id);
    
    return entity;
  }

  describe('Basic Traversal', () => {
    it('should traverse a single entity at center', () => {
      const entity = createEntity('center', 5, 5, 0);
      const center: Coordinate3D = { x: 5, y: 5, z: 0 };
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize);
      
      const result1 = walk.next();
      expect(result1.done).to.be.false;
      expect(result1.entity).to.equal(entity);
      
      const result2 = walk.next();
      expect(result2.done).to.be.true;
      expect(result2.entity).to.be.null;
    });

    it('should handle empty grid', () => {
      const center: Coordinate3D = { x: 0, y: 0, z: 0 };
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize);
      
      const result = walk.next();
      expect(result.done).to.be.true;
      expect(result.entity).to.be.null;
    });

    it('should traverse entities in spiral order from center', () => {
      // Create entities in a 3x3 grid around center
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      // Center cell (1,1)
      const centerEntity = createEntity('center', 15, 15, 0);
      
      // First ring around center
      createEntity('right', 25, 15, 0);     // (2,1)
      createEntity('up', 15, 25, 0);           // (1,2)
      createEntity('left', 5, 15, 0);        // (0,1)
      createEntity('down', 15, 5, 0);        // (1,0)
      
      // Corner entities
      createEntity('up-right', 25, 25, 0); // (2,2)
      createEntity('up-left', 5, 25, 0);    // (0,2)
      createEntity('down-left', 5, 5, 0); // (0,0)
      createEntity('down-right', 25, 5, 0); // (2,0)
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize, 2);
      
      const entities: Entity[] = [];
      for (const result of walk) {
        if (result.done) break;
        entities.push(result.entity!);
      }
      
      // Should start with center, then spiral outward
      expect(entities[0]).to.equal(centerEntity);
      
      // The exact order depends on spiral implementation, but should include all entities
      expect(entities).to.have.length(9);
      expect(entities.map(e => e.id)).to.include.members([
        'center', 'right', 'up', 'left', 'down', 
        'up-right', 'up-left', 'down-left', 'down-right'
      ]);
    });
  });

  describe('Radius Limiting', () => {
    it('should respect maxRadius parameter', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      // Create entities at different distances
      createEntity('center', 15, 15, 0);        // radius 0
      createEntity('close', 25, 15, 0);         // radius 1
      createEntity('far', 35, 15, 0);           // radius 2
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize, 1);
      
      const entities: Entity[] = [];
      for (const result of walk) {
        if (result.done) break;
        entities.push(result.entity!);
      }
      
      // Should only include center and close entities (radius <= 1)
      expect(entities).to.have.length(2);
      expect(entities.map(e => e.id)).to.include('center');
      expect(entities.map(e => e.id)).to.include('close');
      expect(entities.map(e => e.id)).to.not.include('far');
    });

    it('should handle maxRadius of 0 (center only)', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      createEntity('center', 15, 15, 0);
      createEntity('adjacent', 25, 15, 0);
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize, 0);
      
      const entities: Entity[] = [];
      for (const result of walk) {
        if (result.done) break;
        entities.push(result.entity!);
      }
      
      expect(entities).to.have.length(1);
      expect(entities[0].id).to.equal('center');
    });
  });

  describe('Dirty Flag Filtering', () => {
    it('should filter entities by POSITION dirty flag', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      createEntity('position', 15, 15, 0, DirtyFlag.POSITION);
      createEntity('physics', 25, 15, 0, DirtyFlag.PHYSICS);
      createEntity('always', 5, 15, 0, DirtyFlag.ALWAYS);
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize, Infinity, DirtyFlag.POSITION);
      
      const entities: Entity[] = [];
      for (const result of walk) {
        if (result.done) break;
        entities.push(result.entity!);
      }
      
      
      expect(entities).to.have.length(2); // position + always
      expect(entities.map(e => e.id)).to.include('position');
      expect(entities.map(e => e.id)).to.include('always');
      expect(entities.map(e => e.id)).to.not.include('physics');
    });

    it('should skip a crowded cell of unmatched entities without recursing', () => {
      for (let i = 0; i < 50_000; i++) createEntity(`clean-${i}`, 5, 5, 0, DirtyFlag.NONE);
      createEntity('position', 5, 5, 0, DirtyFlag.POSITION);

      const walk = new SpiralSpatialWalk({ x: 5, y: 5, z: 0 }, grid, entityLookup, cellSize, 0, DirtyFlag.POSITION);
      expect(walk.next().entity?.id).to.equal('position');
      expect(walk.next().done).to.be.true;
    });

    it('should include all entities when no dirty flag specified', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      createEntity('position', 15, 15, 0, DirtyFlag.POSITION);
      createEntity('physics', 25, 15, 0, DirtyFlag.PHYSICS);
      createEntity('clean', 5, 15, 0, DirtyFlag.NONE);
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize);
      
      const entities: Entity[] = [];
      for (const result of walk) {
        if (result.done) break;
        entities.push(result.entity!);
      }
      
      expect(entities).to.have.length(3);
    });
  });

  describe('Iterator Interface', () => {
    it('should work with for...of loops', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      createEntity('entity1', 15, 15, 0);
      createEntity('entity2', 25, 15, 0);
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize);
      
      const entities: Entity[] = [];
      for (const result of walk) {
        if (result.done) break;
        entities.push(result.entity!);
      }
      
      expect(entities).to.have.length(2);
    });

    it('should support iterator protocol methods', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      createEntity('entity1', 15, 15, 0);
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize);
      const iterator = walk[Symbol.iterator]();
      
      // Test next method
      const result1 = iterator.next();
      expect(result1.done).to.be.false;
      expect(result1.value.entity?.id).to.equal('entity1');
      
      const result2 = iterator.next();
      expect(result2.done).to.be.true;
      
      // Test return method
      const returnResult = iterator.return?.();
      expect(returnResult?.done).to.be.true;
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing entities in lookup', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      // Add entity to grid but not to lookup
      const cellKey = '1,1,0';
      grid.set(cellKey, new Set(['missing-entity']));
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize);
      
      const result = walk.next();
      expect(result.done).to.be.true;
      expect(result.entity).to.be.null;
    });

    it('should handle multiple entities in same cell', () => {
      const center: Coordinate3D = { x: 15, y: 15, z: 0 };
      
      // Multiple entities in same cell
      const entity1 = createEntity('entity1', 15, 15, 0);
      const entity2 = createEntity('entity2', 16, 16, 0); // Same cell
      const entity3 = createEntity('entity3', 17, 17, 0); // Same cell
      
      const walk = new SpiralSpatialWalk(center, grid, entityLookup, cellSize);
      
      const entities: Entity[] = [];
      for (const result of walk) {
        if (result.done) break;
        entities.push(result.entity!);
      }
      
      expect(entities).to.have.length(3);
      expect(entities).to.include(entity1);
      expect(entities).to.include(entity2);
      expect(entities).to.include(entity3);
    });
  });
}); 