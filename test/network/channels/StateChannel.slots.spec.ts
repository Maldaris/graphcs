import 'reflect-metadata';
import { expect } from 'chai';
import { 
  Entity, 
  World, 
  BaseComponent, 
  Networked, 
  NetworkField, 
  AutoserdesBuilder, 
  DeserializedData,
  DirtyFlag,
} from '../../../src';
import { StateChannel } from '../../../src/network/channels/StateChannel';
import { MessageFactory } from '../../../src/network/messages/factory';

// Test component
@Networked()
class TestComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;
  
  @NetworkField()
  public readonly value: number;
  
  constructor(value = 0) {
    super();
    this.value = value;
  }
  
  static Builder = class implements AutoserdesBuilder<TestComponent> {
    _value = 0;
    
    static create() { return new this(); }
    
    static fromData(data: DeserializedData) {
      return this.create().withValue((data.value as number) ?? 0);
    }
    
    withValue(v: number) { this._value = v; return this; }
    
    build() { return new TestComponent(this._value); }
  };
}

describe('StateChannel Slot Serialization', () => {
  let world: World;
  let stateChannel: StateChannel;
  let messageFactory: MessageFactory;
  
  beforeEach(() => {
    world = new World();
    messageFactory = new MessageFactory();
    stateChannel = new StateChannel(world, messageFactory);
  });
  
  describe('serializeAllEntities', () => {
    it('should include registeredSlots for container entities', () => {
      const container = new Entity('container-1');
      container.addComponent(new TestComponent(42));
      container.registerSlot('leftHand');
      container.registerSlot('rightHand');
      container.registerSlot('belt_0');
      
      world.createEntity(container);
      
      const entities = stateChannel.getWorldEntities();
      const serialized = stateChannel.serializeAllEntities(entities);
      
      expect(serialized.length).to.equal(1);
      expect(serialized[0].id).to.equal('container-1');
      expect(serialized[0].registeredSlots).to.have.members(['leftHand', 'rightHand', 'belt_0']);
    });
    
    it('should include slotId for entities in parent slots', () => {
      const parent = new Entity('parent-1');
      const child = new Entity('child-1');
      
      parent.addComponent(new TestComponent(1));
      child.addComponent(new TestComponent(2));
      
      parent.registerSlot('leftHand');
      
      world.createEntity(parent);
      parent.setChildInSlot('leftHand', child);
      world.createEntity(child);
      
      const entities = stateChannel.getWorldEntities();
      const serialized = stateChannel.serializeAllEntities(entities);
      
      const childSerialized = serialized.find(e => e.id === 'child-1');
      expect(childSerialized).to.exist;
      expect(childSerialized!.parentId).to.equal('parent-1');
      expect(childSerialized!.slotId).to.equal('leftHand');
    });
    
    it('should not include slotId for unslotted children', () => {
      const parent = new Entity('parent-1');
      const child = new Entity('child-1');
      
      parent.addComponent(new TestComponent(1));
      child.addComponent(new TestComponent(2));
      
      world.createEntity(parent);
      child.setParent(parent); // Unslotted
      world.createEntity(child);
      
      const entities = stateChannel.getWorldEntities();
      const serialized = stateChannel.serializeAllEntities(entities);
      
      const childSerialized = serialized.find(e => e.id === 'child-1');
      expect(childSerialized).to.exist;
      expect(childSerialized!.parentId).to.equal('parent-1');
      expect(childSerialized!.slotId).to.be.null;
    });
    
    it('should omit registeredSlots when empty', () => {
      const entity = new Entity('entity-1');
      entity.addComponent(new TestComponent(1));
      
      world.createEntity(entity);
      
      const entities = stateChannel.getWorldEntities();
      const serialized = stateChannel.serializeAllEntities(entities);
      
      expect(serialized[0].registeredSlots).to.be.undefined;
    });
  });
  
  describe('trackEntityCreation', () => {
    it('should track slotId for slotted entity creation', () => {
      const parent = new Entity('parent-1');
      const child = new Entity('child-1');
      
      parent.addComponent(new TestComponent(1));
      child.addComponent(new TestComponent(2));
      
      parent.registerSlot('leftHand');
      
      world.createEntity(parent);
      parent.setChildInSlot('leftHand', child);
      world.createEntity(child);
      
      stateChannel.trackEntityCreation(child);
      
      // Access pending creates directly
      const createData = stateChannel.pendingCreates.get('child-1');
      
      expect(createData).to.exist;
      expect(createData!.slotId).to.equal('leftHand');
    });
    
    it('should track registeredSlots for container creation', () => {
      const container = new Entity('container-1');
      container.addComponent(new TestComponent(1));
      container.registerSlot('slot_a');
      container.registerSlot('slot_b');
      
      world.createEntity(container);
      stateChannel.trackEntityCreation(container);
      
      // Access pending creates directly
      const createData = stateChannel.pendingCreates.get('container-1');
      
      expect(createData).to.exist;
      expect(createData!.registeredSlots).to.have.members(['slot_a', 'slot_b']);
    });
  });
});

