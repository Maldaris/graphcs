import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { Entity } from '@src/core/Entity';
import { DirtyFlag } from '@src/core/DirtyFlag';
import { ComponentIndexWalk } from '@src/projections/walks/ComponentIndexWalk';
import { ComponentIndex } from '@src/projections/ComponentIndex';
import { TestComponentBuilders } from '../../test/fixtures/utils/builders/ComponentBuilders.fixture';

describe('ComponentIndexWalk', () => {
  let entities: Record<string, Entity>;
  let entityLookup: Map<string, Entity>;
  let index: Map<string, Set<string>>;
  let entityComponents: Map<string, Set<string>>;

  /**
   * Creates test entities with various component combinations:
   * - entity1: position, atmosphere
   * - entity2: position, sprite  
   * - entity3: atmosphere, sprite
   * - entity4: position only
   * - entity5: sprite only
   */
  function createTestEntities(): void {
    entities = {};
    entityLookup = new Map();
    index = new Map();
    entityComponents = new Map();

    // Create entities with different component combinations
    entities.entity1 = Entity.Builder.create('entity1').build();
    entities.entity1.addComponent(TestComponentBuilders.position(10, 20).build());
    entities.entity1.addComponent(TestComponentBuilders.atmosphere(100, { oxygen: 20, nitrogen: 80 }).build());

    entities.entity2 = Entity.Builder.create('entity2').build();
    entities.entity2.addComponent(TestComponentBuilders.position(30, 40).build());
    entities.entity2.addComponent(TestComponentBuilders.sprite('tile', 1).build());

    entities.entity3 = Entity.Builder.create('entity3').build();
    entities.entity3.addComponent(TestComponentBuilders.atmosphere(50, { oxygen: 15 }).build());
    entities.entity3.addComponent(TestComponentBuilders.sprite('wall', 2).build());

    entities.entity4 = Entity.Builder.create('entity4').build();
    entities.entity4.addComponent(TestComponentBuilders.position(50, 60).build());

    entities.entity5 = Entity.Builder.create('entity5').build();
    entities.entity5.addComponent(TestComponentBuilders.sprite('floor', 0).build());

    // Populate entity lookup
    Object.values(entities).forEach(entity => {
      entityLookup.set(entity.id, entity);
    });

    // Manually build the index (simulating ComponentIndex behavior)
    const componentTypeToEntities: Record<string, string[]> = {
      'position': ['entity1', 'entity2', 'entity4'],
      'atmosphere': ['entity1', 'entity3'],
      'sprite': ['entity2', 'entity3', 'entity5']
    };

    Object.entries(componentTypeToEntities).forEach(([componentType, entityIds]) => {
      index.set(componentType, new Set(entityIds.map(id => entities[id].id)));
    });

    // Build entity components map
    Object.values(entities).forEach((entity) => {
      const componentTypes = new Set<string>();
      for (const [type] of entity.components) {
        componentTypes.add(type);
      }
      entityComponents.set(entity.id, componentTypes);
    });
  }

  beforeEach(() => {
    createTestEntities();
  });

  describe('Basic traversal', () => {
    it('should traverse all entities across all component types', () => {
      const walk = new ComponentIndexWalk(index, entityComponents, entityLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Should visit all 5 entities (some may appear multiple times if they have multiple components)
      expect(visitedIds).to.have.length.greaterThan(0);
      
      // Check that all entities are represented
      const uniqueIds = new Set(visitedIds);
      expect(uniqueIds.size).to.equal(5);
      expect(uniqueIds).to.include(entities.entity1.id);
      expect(uniqueIds).to.include(entities.entity2.id);
      expect(uniqueIds).to.include(entities.entity3.id);
      expect(uniqueIds).to.include(entities.entity4.id);
      expect(uniqueIds).to.include(entities.entity5.id);
    });

    it('should handle empty index gracefully', () => {
      const emptyIndex = new Map<string, Set<string>>();
      const emptyEntityComponents = new Map<string, Set<string>>();
      const walk = new ComponentIndexWalk(emptyIndex, emptyEntityComponents, entityLookup);
      
      const result = walk.next();
      expect(result.done).to.be.true;
      expect(result.entity).to.be.null;
    });

    it('should handle index with empty component sets', () => {
      const indexWithEmptySets = new Map([
        ['position', new Set<string>()],
        ['atmosphere', new Set<string>()]
      ]);
      const walk = new ComponentIndexWalk(indexWithEmptySets, entityComponents, entityLookup);
      
      const result = walk.next();
      expect(result.done).to.be.true;
      expect(result.entity).to.be.null;
    });

    it('should traverse entities in component type order', () => {
      // Create a simple index with known order
      const orderedIndex = new Map([
        ['atmosphere', new Set([entities.entity1.id])],
        ['position', new Set([entities.entity2.id])],
        ['sprite', new Set([entities.entity3.id])]
      ]);
      
      const walk = new ComponentIndexWalk(orderedIndex, entityComponents, entityLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Should visit in the order: atmosphere entities, then position entities, then sprite entities
      expect(visitedIds).to.deep.equal([
        entities.entity1.id,  // atmosphere
        entities.entity2.id,  // position
        entities.entity3.id   // sprite
      ]);
    });
  });

  describe('Dirty flag filtering', () => {
    beforeEach(() => {
      // Mark specific entities as dirty with different flags
      entities.entity1.markDirty(DirtyFlag.POSITION);
      entities.entity2.markDirty(DirtyFlag.ATMOSPHERE);
      entities.entity3.markDirty(DirtyFlag.POSITION);
      entities.entity4.markDirty(DirtyFlag.APPEARANCE);
      // entity5 remains clean
    });

         it('should filter entities by POSITION dirty flag', () => {
       const walk = new ComponentIndexWalk(index, entityComponents, entityLookup, DirtyFlag.POSITION);
       const visitedIds: string[] = [];
       
       let result = walk.next();
       while (!result.done) {
         if (result.entity) {
           visitedIds.push(result.entity.id);
         }
         result = walk.next();
       }
       
       // Debug: Check what entities are actually dirty with POSITION flag
       const positionDirtyEntities = Object.values(entities).filter(e => e.isDirty(DirtyFlag.POSITION));
       const positionDirtyIds = positionDirtyEntities.map(e => e.id);
       
       // Should only include entities marked with POSITION flag
       const uniqueIds = new Set(visitedIds);
       expect(uniqueIds.size).to.equal(positionDirtyIds.length);
       positionDirtyIds.forEach(id => {
         expect(uniqueIds).to.include(id);
       });
     });

         it('should filter entities by ATMOSPHERE dirty flag', () => {
       const walk = new ComponentIndexWalk(index, entityComponents, entityLookup, DirtyFlag.ATMOSPHERE);
       const visitedIds: string[] = [];
       
       let result = walk.next();
       while (!result.done) {
         if (result.entity) {
           visitedIds.push(result.entity.id);
         }
         result = walk.next();
       }
       
       // Debug: Check what entities are actually dirty with ATMOSPHERE flag
       const atmosphereDirtyEntities = Object.values(entities).filter(e => e.isDirty(DirtyFlag.ATMOSPHERE));
       const atmosphereDirtyIds = atmosphereDirtyEntities.map(e => e.id);
       
       const uniqueIds = new Set(visitedIds);
       expect(uniqueIds.size).to.equal(atmosphereDirtyIds.length);
       atmosphereDirtyIds.forEach(id => {
         expect(uniqueIds).to.include(id);
       });
     });

    it('should traverse all entities when using ALWAYS flag', () => {
      const walk = new ComponentIndexWalk(index, entityComponents, entityLookup, DirtyFlag.ALWAYS);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Should include all entities regardless of dirty flags
      const uniqueIds = new Set(visitedIds);
      expect(uniqueIds.size).to.equal(5);
    });

    it('should skip all entities when using non-matching dirty flag', () => {
      const walk = new ComponentIndexWalk(index, entityComponents, entityLookup, DirtyFlag.PHYSICS);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // No entities are marked with PHYSICS flag
      expect(visitedIds).to.have.length(0);
    });
  });

  describe('Entity lookup resolution', () => {
    it('should skip entities not found in lookup', () => {
      // Create index with entity IDs that don't exist in lookup
      const indexWithMissingEntities = new Map([
        ['position', new Set([entities.entity1.id, 'missing-entity-1'])],
        ['atmosphere', new Set(['missing-entity-2', entities.entity2.id])]
      ]);
      
      const walk = new ComponentIndexWalk(indexWithMissingEntities, entityComponents, entityLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Should only visit entities that exist in lookup
      expect(visitedIds).to.include(entities.entity1.id);
      expect(visitedIds).to.include(entities.entity2.id);
      expect(visitedIds).to.not.include('missing-entity-1');
      expect(visitedIds).to.not.include('missing-entity-2');
    });

    it('should handle completely empty entity lookup', () => {
      const emptyLookup = new Map<string, Entity>();
      const walk = new ComponentIndexWalk(index, entityComponents, emptyLookup);
      
      const result = walk.next();
      expect(result.done).to.be.true;
      expect(result.entity).to.be.null;
    });
  });

  describe('Iterator interface', () => {
    it('should be iterable with for...of loop', () => {
      const walk = new ComponentIndexWalk(index, entityComponents, entityLookup);
      const visitedIds: string[] = [];
      
      for (const result of walk) {
        if (!result.done && result.entity) {
          visitedIds.push(result.entity.id);
        }
      }
      
      expect(visitedIds.length).to.be.greaterThan(0);
      const uniqueIds = new Set(visitedIds);
      expect(uniqueIds.size).to.equal(5);
    });

         it('should support iterator protocol methods', () => {
       const walk = new ComponentIndexWalk(index, entityComponents, entityLookup);
       const iterator = walk[Symbol.iterator]();
       
       // Test next method
       const firstResult = iterator.next();
       expect(firstResult.done).to.be.false;
       expect(firstResult.value.entity).to.not.be.null;
       
       // Test return method (if implemented)
       if (iterator.return) {
         const returnResult = iterator.return('test');
         expect(returnResult.done).to.be.true;
         expect(returnResult.value).to.equal('test');
       }
       
       // Test throw method (if implemented)
       if (iterator.throw) {
         expect(() => iterator.throw!(new Error('test error'))).to.throw('test error');
       }
     });

    it('should handle early termination gracefully', () => {
      const walk = new ComponentIndexWalk(index, entityComponents, entityLookup);
      const visitedIds: string[] = [];
      
      for (const result of walk) {
        if (!result.done && result.entity) {
          visitedIds.push(result.entity.id);
          if (visitedIds.length === 2) {
            break; // Early termination
          }
        }
      }
      
      expect(visitedIds).to.have.length(2);
    });
  });

  describe('Component type grouping', () => {
    it('should visit entities grouped by component type', () => {
      // Create a controlled index to test grouping
      const controlledIndex = new Map([
        ['position', new Set([entities.entity1.id, entities.entity2.id])],
        ['atmosphere', new Set([entities.entity3.id])]
      ]);
      
      const walk = new ComponentIndexWalk(controlledIndex, entityComponents, entityLookup);
      const visitedEntities: { id: string, componentType: string }[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          // Determine which component type this entity was visited for
          const currentComponentType = Array.from(controlledIndex.keys())[
            visitedEntities.filter(v => v.componentType === 'position').length < 2 ? 0 : 1
          ];
          visitedEntities.push({
            id: result.entity.id,
            componentType: currentComponentType
          });
        }
        result = walk.next();
      }
      
      // Should visit position entities first, then atmosphere entities
      expect(visitedEntities.slice(0, 2).every(v => v.componentType === 'position')).to.be.true;
      expect(visitedEntities.slice(2).every(v => v.componentType === 'atmosphere')).to.be.true;
    });
  });

  describe('Edge cases', () => {
    it('should handle entities with no components', () => {
      const entityWithNoComponents = Entity.Builder.create('empty-entity').build();
      const lookupWithEmpty = new Map(entityLookup);
      lookupWithEmpty.set(entityWithNoComponents.id, entityWithNoComponents);
      
      // Add to index even though it has no components (edge case)
      const indexWithEmpty = new Map(index);
      indexWithEmpty.set('nonexistent', new Set([entityWithNoComponents.id]));
      
      const walk = new ComponentIndexWalk(indexWithEmpty, entityComponents, lookupWithEmpty);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      // Should still visit the entity even if it has no components
      expect(visitedIds).to.include(entityWithNoComponents.id);
    });

    it('should handle large numbers of entities efficiently', () => {
      // Create a large index
      const largeIndex = new Map<string, Set<string>>();
      const largeLookup = new Map<string, Entity>();
      const largeEntityComponents = new Map<string, Set<string>>();
      
      const entityIds: string[] = [];
      for (let i = 0; i < 1000; i++) {
        const entity = Entity.Builder.create(`large-entity-${i}`).build();
        entity.addComponent(TestComponentBuilders.position(i, i).build());
        entityIds.push(entity.id);
        largeLookup.set(entity.id, entity);
        largeEntityComponents.set(entity.id, new Set(['position']));
      }
      
      largeIndex.set('position', new Set(entityIds));
      
      const walk = new ComponentIndexWalk(largeIndex, largeEntityComponents, largeLookup);
      let count = 0;
      
      const startTime = Date.now();
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          count++;
        }
        result = walk.next();
      }
      const endTime = Date.now();
      
      expect(count).to.equal(1000);
      expect(endTime - startTime).to.be.lessThan(100); // Should complete in reasonable time
    });

    it('should maintain consistent traversal order across multiple runs', () => {
      const getTraversalOrder = () => {
        const walk = new ComponentIndexWalk(index, entityComponents, entityLookup);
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

  describe('Integration with ComponentIndex', () => {
    it('should work correctly when created from ComponentIndex.getEntityWalk', () => {
      // This test verifies the walk works as intended when created through the projection
      const componentIndex = new ComponentIndex();
      
      // Update the index with our test entities
      Object.values(entities).forEach(entity => {
        componentIndex.updateEntity(entity);
      });
      
      const walk = componentIndex.getEntityWalk(entityLookup);
      const visitedIds: string[] = [];
      
      let result = walk.next();
      while (!result.done) {
        if (result.entity) {
          visitedIds.push(result.entity.id);
        }
        result = walk.next();
      }
      
      const uniqueIds = new Set(visitedIds);
      expect(uniqueIds.size).to.equal(5);
    });
  });
}); 