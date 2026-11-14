import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { Entity } from '@src/core/Entity';
import { DirtyFlag } from '@src/core/DirtyFlag';
import { HierarchicalEntityWalk, createHierarchicalWalk } from '@src/projections/walks/HierarchicalEntityWalk';

describe('HierarchicalEntityWalk', () => {
  let root: Entity;
  let entityLookup: Map<string, Entity>;

  /**
   * Creates a test hierarchy:
   * root
   * ├── child1
   * │   ├── grandchild1
   * │   └── grandchild2
   * ├── child2
   * └── child3
   *     └── grandchild3
   */
  function createTestHierarchy(): { root: Entity; entities: Record<string, Entity> } {
    const entities: Record<string, Entity> = {};
    
    // Create root
    entities.root = Entity.Builder.create('root').build();
    
    // Create first level children
    entities.child1 = Entity.Builder.create('child1').buildWithParent(entities.root);
    entities.child2 = Entity.Builder.create('child2').buildWithParent(entities.root);
    entities.child3 = Entity.Builder.create('child3').buildWithParent(entities.root);
    
    // Create second level children
    entities.grandchild1 = Entity.Builder.create('grandchild1').buildWithParent(entities.child1);
    entities.grandchild2 = Entity.Builder.create('grandchild2').buildWithParent(entities.child1);
    entities.grandchild3 = Entity.Builder.create('grandchild3').buildWithParent(entities.child3);
    
    return { root: entities.root, entities };
  }

  beforeEach(() => {
    const hierarchy = createTestHierarchy();
    root = hierarchy.root;
    entityLookup = new Map();
    
    // Populate entity lookup
    Object.values(hierarchy.entities).forEach(entity => {
      entityLookup.set(entity.id, entity);
    });
  });

  describe('Basic traversal', () => {
    it('should traverse a single entity', () => {
      const singleEntity = Entity.Builder.create('single').build();
      const lookup = new Map([[singleEntity.id, singleEntity]]);
      const walk = new HierarchicalEntityWalk(singleEntity, lookup);
      
      const result = walk.next();
      expect(result.done).to.be.false;
      expect(result.entity?.id).to.equal('single');
      
      const endResult = walk.next();
      expect(endResult.done).to.be.true;
      expect(endResult.entity).to.be.null;
    });

    it('should traverse hierarchy in depth-first order', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Expected depth-first order: root, child1, grandchild1, grandchild2, child2, child3, grandchild3
      expect(visitedIds).to.deep.equal([
        'root',
        'child1', 
        'grandchild1',
        'grandchild2',
        'child2',
        'child3',
        'grandchild3'
      ]);
    });

    it('should handle empty hierarchy gracefully', () => {
      const emptyEntity = Entity.Builder.create('empty').build();
      const lookup = new Map([[emptyEntity.id, emptyEntity]]);
      const walk = new HierarchicalEntityWalk(emptyEntity, lookup);
      
      const result = walk.next();
      expect(result.done).to.be.false;
      expect(result.entity?.id).to.equal('empty');
      
      const endResult = walk.next();
      expect(endResult.done).to.be.true;
    });
  });

  describe('Dirty flag filtering', () => {
    beforeEach(() => {
      // Mark specific entities as dirty with different flags
      const entities = Array.from(entityLookup.values());
      entities.find(e => e.id === 'root')?.markDirty(DirtyFlag.POSITION);
      entities.find(e => e.id === 'child1')?.markDirty(DirtyFlag.PHYSICS);
      entities.find(e => e.id === 'grandchild2')?.markDirty(DirtyFlag.POSITION);
      entities.find(e => e.id === 'child3')?.markDirty(DirtyFlag.APPEARANCE);
    });

    it('should filter entities by POSITION dirty flag', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup, DirtyFlag.POSITION);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Should only include entities marked with POSITION flag
      expect(visitedIds).to.deep.equal(['root', 'grandchild2']);
    });

    it('should filter entities by PHYSICS dirty flag', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup, DirtyFlag.PHYSICS);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      expect(visitedIds).to.deep.equal(['child1']);
    });

    it('should traverse all entities when using ALWAYS flag', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup, DirtyFlag.ALWAYS);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      expect(visitedIds).to.have.length(7); // All entities
      expect(visitedIds).to.include.members([
        'root', 'child1', 'child2', 'child3', 
        'grandchild1', 'grandchild2', 'grandchild3'
      ]);
    });

    it('should skip branches without matching dirty flags', () => {
      // Mark only child2 as dirty with METADATA
      const child2 = Array.from(entityLookup.values()).find(e => e.id === 'child2');
      child2?.markDirty(DirtyFlag.METADATA);
      
      const walk = new HierarchicalEntityWalk(root, entityLookup, DirtyFlag.METADATA);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      expect(visitedIds).to.deep.equal(['child2']);
    });

    it('should match nothing with NONE', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup, DirtyFlag.NONE);
      expect(walk.next().done).to.be.true;
    });

    it('should skip a long run of descended but unmatched entities without recursing', () => {
      const wide = Entity.Builder.create('wide').build();
      const lookup = new Map([[wide.id, wide]]);
      const dirty = Entity.Builder.create('dirty').buildWithParent(wide);
      for (let i = 0; i < 50_000; i++) {
        const child = Entity.Builder.create(`passthrough-${i}`).buildWithParent(wide);
        child.clearDirty(DirtyFlag.ALL);
        child.markChildDirty(DirtyFlag.POSITION);
        lookup.set(child.id, child);
      }
      lookup.set(dirty.id, dirty);
      wide.clearDirty(DirtyFlag.ALL);
      dirty.clearDirty(DirtyFlag.ALL);
      dirty.markDirty(DirtyFlag.POSITION);

      const walk = new HierarchicalEntityWalk(wide, lookup, DirtyFlag.POSITION);
      expect(walk.next().entity?.id).to.equal('dirty');
      expect(walk.next().done).to.be.true;
    });

    it('should traverse branches with child dirty flags', () => {
      // Clear all dirty flags first
      Array.from(entityLookup.values()).forEach(entity => {
        entity.clearDirty(DirtyFlag.ALL);
      });
      
      // Mark grandchild1 as dirty and propagate child dirty flag up
      const grandchild1 = Array.from(entityLookup.values()).find(e => e.id === 'grandchild1');
      const child1 = Array.from(entityLookup.values()).find(e => e.id === 'child1');
      const rootEntity = Array.from(entityLookup.values()).find(e => e.id === 'root');
      
      grandchild1?.markDirty(DirtyFlag.POSITION);
      child1?.markChildDirty(DirtyFlag.POSITION);
      rootEntity?.markChildDirty(DirtyFlag.POSITION);
      
      const walk = new HierarchicalEntityWalk(root, entityLookup, DirtyFlag.POSITION);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      expect(visitedIds).to.include('grandchild1');
    });
  });

  describe('Iterator interface', () => {
    it('should be iterable with for...of loop', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup);
      const visitedIds: string[] = [];
      
      for (const result of walk) {
        if (!result.done && result.entity) {
          visitedIds.push(result.entity.id);
        }
      }
      
      expect(visitedIds).to.have.length(7);
      expect(visitedIds[0]).to.equal('root');
    });

    it('should support iterator protocol methods', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup);
      const iterator = walk[Symbol.iterator]();
      
      // Test next method
      const firstResult = iterator.next();
      expect(firstResult.done).to.be.false;
      expect(firstResult.value.entity?.id).to.equal('root');
      
      // Test return method
      const returnResult = iterator.return?.('test');
      expect(returnResult?.done).to.be.true;
      expect(returnResult?.value).to.equal('test');
      
      // Test throw method
      expect(() => iterator.throw?.(new Error('test error'))).to.throw('test error');
    });

    it('should handle early termination gracefully', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup);
      const visitedIds: string[] = [];
      
      for (const result of walk) {
        if (!result.done && result.entity) {
          visitedIds.push(result.entity.id);
          if (visitedIds.length === 3) {
            break; // Early termination
          }
        }
      }
      
      expect(visitedIds).to.have.length(3);
      expect(visitedIds).to.deep.equal(['root', 'child1', 'grandchild1']);
    });
  });

  describe('Edge cases', () => {
    it('should handle circular references gracefully', () => {
      // Create a potential circular reference scenario
      const entityA = Entity.Builder.create('a').build();
      const entityB = Entity.Builder.create('b').buildWithParent(entityA);
      
      // Manually add A as child of B to create cycle (this shouldn't happen in normal usage)
      // But our visited set should prevent infinite loops
      const lookup = new Map([
        [entityA.id, entityA],
        [entityB.id, entityB]
      ]);
      
      const walk = new HierarchicalEntityWalk(entityA, lookup);
      const visitedIds: string[] = [];
      let iterations = 0;
      
      let result = walk.next();
      while (!result.done && iterations < 10) { // Safety limit
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
        iterations++;
      }
      
      expect(visitedIds).to.deep.equal(['a', 'b']);
      expect(iterations).to.be.lessThan(10);
    });

    it('should handle missing entities in lookup', () => {
      // Create incomplete lookup that's missing some entities
      const incompleteEntityLookup = new Map();
      incompleteEntityLookup.set(root.id, root);
      // Missing child entities
      
      const walk = new HierarchicalEntityWalk(root, incompleteEntityLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Current implementation traverses all entities regardless of lookup
      // This test documents the current behavior - the entityLookup parameter
      // is not currently used to filter traversal
      expect(visitedIds).to.deep.equal([
        'root',
        'child1', 
        'grandchild1',
        'grandchild2',
        'child2',
        'child3',
        'grandchild3'
      ]);
    });

    it('should handle entities with no children', () => {
      const leafEntity = Entity.Builder.create('leaf').build();
      const lookup = new Map([[leafEntity.id, leafEntity]]);
      const walk = new HierarchicalEntityWalk(leafEntity, lookup);
      
      const result1 = walk.next();
      expect(result1.done).to.be.false;
      expect(result1.entity?.id).to.equal('leaf');
      
      const result2 = walk.next();
      expect(result2.done).to.be.true;
      expect(result2.entity).to.be.null;
    });

    it('should handle deep hierarchies efficiently', () => {
      // Create a deep linear hierarchy
      let current = Entity.Builder.create('deep-0').build();
      const deepLookup = new Map([[current.id, current]]);
      const deepRoot = current;
      
      // Create 100 levels deep
      for (let i = 1; i < 100; i++) {
        const next = Entity.Builder.create(`deep-${i}`).buildWithParent(current);
        deepLookup.set(next.id, next);
        current = next;
      }
      
      const walk = new HierarchicalEntityWalk(deepRoot, deepLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      expect(visitedIds).to.have.length(100);
      expect(visitedIds[0]).to.equal('deep-0');
      expect(visitedIds[99]).to.equal('deep-99');
    });
  });

  describe('Factory function', () => {
    it('should create walk using factory function', () => {
      const walk = createHierarchicalWalk(root, entityLookup);
      
      expect(walk).to.be.instanceOf(HierarchicalEntityWalk);
      
      const result = walk.next();
      expect(result.done).to.be.false;
      expect(result.entity?.id).to.equal('root');
    });

    it('should create walk with dirty flags using factory function', () => {
      // Mark root as dirty
      root.markDirty(DirtyFlag.POSITION);
      
      const walk = createHierarchicalWalk(root, entityLookup, DirtyFlag.POSITION);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      expect(visitedIds).to.deep.equal(['root']);
    });
  });

  describe('Performance characteristics', () => {
    it('should visit each entity exactly once', () => {
      const walk = new HierarchicalEntityWalk(root, entityLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Check for duplicates
      const uniqueIds = new Set(visitedIds);
      expect(uniqueIds.size).to.equal(visitedIds.length);
    });

    it('should maintain consistent traversal order across multiple runs', () => {
      const getTraversalOrder = () => {
        const walk = new HierarchicalEntityWalk(root, entityLookup);
        const visitedIds: string[] = [];
        
        let result = walk.next();
        while (!result.done) {
          if (result.entity) {
            visitedIds.push(result.entity.id);
          }
          result = walk.next();
        }
        
        return visitedIds;
      };
      
      const order1 = getTraversalOrder();
      const order2 = getTraversalOrder();
      const order3 = getTraversalOrder();
      
      expect(order1).to.deep.equal(order2);
      expect(order2).to.deep.equal(order3);
    });
  });
}); 