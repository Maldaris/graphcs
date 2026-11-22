import 'reflect-metadata';
import { expect } from 'chai';
import { 
  ReplicatedWorld, 
  BaseComponent, 
  Networked, 
  NetworkField, 
  AutoserdesBuilder, 
  DeserializedData,
  DirtyFlag,
} from '../../src';
import type { SerializedEntity, NetworkOperation } from '../../src/core/ReplicatedWorld';

// Test component for serialization
@Networked()
class TestItemComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.CONTENTS;
  
  @NetworkField()
  public readonly name: string;
  
  constructor(name = 'test') {
    super();
    this.name = name;
  }
  
  static Builder = class implements AutoserdesBuilder<TestItemComponent> {
    _name = 'test';
    
    static create() { return new this(); }
    
    static fromData(data: DeserializedData) {
      return this.create().withName((data.name as string) ?? 'test');
    }
    
    withName(n: string) { this._name = n; return this; }
    
    build() { return new TestItemComponent(this._name); }
  };
}

describe('ReplicatedWorld Slot Handling', () => {
  describe('applyWorldState with slots', () => {
    it('should register slots from serialized entities', () => {
      const world = new ReplicatedWorld();
      
      const entities: SerializedEntity[] = [
        {
          id: 'player-1',
          parentId: null,
          slotId: null,
          components: {
            TestItemComponent: { type: 'TestItemComponent', name: 'player' },
          },
          registeredSlots: ['leftHand', 'rightHand', 'belt_0'],
        },
      ];
      
      world.applyWorldState(entities);
      
      const player = world.getEntity('player-1');
      expect(player).to.exist;
      expect(player!.hasSlot('leftHand')).to.be.true;
      expect(player!.hasSlot('rightHand')).to.be.true;
      expect(player!.hasSlot('belt_0')).to.be.true;
    });
    
    it('should place entities in parent slots', () => {
      const world = new ReplicatedWorld();
      
      const entities: SerializedEntity[] = [
        {
          id: 'player-1',
          parentId: null,
          slotId: null,
          components: {
            TestItemComponent: { type: 'TestItemComponent', name: 'player' },
          },
          registeredSlots: ['leftHand', 'rightHand'],
        },
        {
          id: 'pickaxe-1',
          parentId: 'player-1',
          slotId: 'leftHand',
          components: {
            TestItemComponent: { type: 'TestItemComponent', name: 'pickaxe' },
          },
        },
      ];
      
      world.applyWorldState(entities);
      
      const player = world.getEntity('player-1');
      const pickaxe = world.getEntity('pickaxe-1');
      
      expect(player).to.exist;
      expect(pickaxe).to.exist;
      expect(player!.getChildInSlot('leftHand')).to.equal(pickaxe);
      expect(player!.getSlotForChild(pickaxe!)).to.equal('leftHand');
    });
    
    it('should handle unslotted children correctly', () => {
      const world = new ReplicatedWorld();
      
      const entities: SerializedEntity[] = [
        {
          id: 'parent-1',
          parentId: null,
          components: {
            TestItemComponent: { type: 'TestItemComponent', name: 'parent' },
          },
        },
        {
          id: 'child-1',
          parentId: 'parent-1',
          slotId: null, // Unslotted
          components: {
            TestItemComponent: { type: 'TestItemComponent', name: 'child' },
          },
        },
      ];
      
      world.applyWorldState(entities);
      
      const parent = world.getEntity('parent-1');
      const child = world.getEntity('child-1');
      
      expect(child!.parent).to.equal(parent);
      expect(parent!.getSlotForChild(child!)).to.be.null; // Not in a slot
    });
  });
  
  describe('applyOperations with slots', () => {
    it('should create entity with registered slots', () => {
      const world = new ReplicatedWorld();
      
      const operations: NetworkOperation[] = [
        {
          op: 'create_entity',
          entityId: 'container-1',
          parentId: null,
          components: [
            { type: 'TestItemComponent', name: 'container' },
          ],
          registeredSlots: ['slot_a', 'slot_b'],
          serverTick: 1,
        },
      ];
      
      world.applyOperations(operations);
      
      const container = world.getEntity('container-1');
      expect(container).to.exist;
      expect(container!.hasSlot('slot_a')).to.be.true;
      expect(container!.hasSlot('slot_b')).to.be.true;
    });
    
    it('should create entity and place in parent slot', () => {
      const world = new ReplicatedWorld();
      
      // First create parent with slots
      world.applyOperations([
        {
          op: 'create_entity',
          entityId: 'player-1',
          parentId: null,
          components: [
            { type: 'TestItemComponent', name: 'player' },
          ],
          registeredSlots: ['leftHand'],
          serverTick: 1,
        },
      ]);
      
      // Then create child in slot
      world.applyOperations([
        {
          op: 'create_entity',
          entityId: 'item-1',
          parentId: 'player-1',
          slotId: 'leftHand',
          components: [
            { type: 'TestItemComponent', name: 'sword' },
          ],
          serverTick: 2,
        },
      ]);
      
      const player = world.getEntity('player-1');
      const item = world.getEntity('item-1');
      
      expect(player!.getChildInSlot('leftHand')).to.equal(item);
    });
  });

  describe('create_entity for an entity the client already has', () => {
    it('takes the newer components, parent and slots from the create', () => {
      const world = new ReplicatedWorld();
      world.applyWorldState([
        { id: 'player-1', parentId: null, components: { TestItemComponent: { type: 'TestItemComponent', name: 'player' } }, registeredSlots: ['leftHand'] },
        { id: 'item-1', parentId: null, components: { TestItemComponent: { type: 'TestItemComponent', name: 'stale' } } },
      ]);
      const item = world.getEntity('item-1')!;
      item.clearDirty(DirtyFlag.ALL);

      world.applyOperations([{
        op: 'create_entity',
        entityId: 'item-1',
        parentId: 'player-1',
        slotId: 'leftHand',
        components: [{ type: 'TestItemComponent', name: 'fresh' }],
        registeredSlots: ['pocket'],
        serverTick: 2,
      }]);

      expect(world.getEntity('item-1')).to.equal(item);
      expect(item.getComponent(TestItemComponent)!.name).to.equal('fresh');
      expect(item.isDirty(DirtyFlag.CONTENTS)).to.be.true;
      expect(item.hasSlot('pocket')).to.be.true;
      expect(world.getEntity('player-1')!.getChildInSlot('leftHand')).to.equal(item);
    });
  });
});

