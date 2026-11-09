import 'reflect-metadata';
import { expect } from 'chai';
import { Entity, World, ChildAddedEvent, ChildRemovedEvent, SlotDetachEvent, BaseEvent } from '../../src';

describe('Entity Named Slots', () => {
  describe('registerSlot / unregisterSlot', () => {
    it('should register a slot', () => {
      const entity = new Entity();
      entity.registerSlot('leftHand');
      
      expect(entity.hasSlot('leftHand')).to.be.true;
    });
    
    it('should get all registered slots', () => {
      const entity = new Entity();
      entity.registerSlot('leftHand');
      entity.registerSlot('rightHand');
      entity.registerSlot('belt_0');
      
      const slots = entity.getRegisteredSlots();
      expect(slots).to.have.members(['leftHand', 'rightHand', 'belt_0']);
    });
    
    it('should throw when registering duplicate slot', () => {
      const entity = new Entity();
      entity.registerSlot('leftHand');
      
      expect(() => entity.registerSlot('leftHand'))
        .to.throw("already registered");
    });
    
    it('should unregister a slot', () => {
      const entity = new Entity();
      entity.registerSlot('leftHand');
      entity.unregisterSlot('leftHand');
      
      expect(entity.hasSlot('leftHand')).to.be.false;
    });
    
    it('should unregister occupied slot and return child', () => {
      const parent = new Entity();
      const child = new Entity();
      
      parent.registerSlot('leftHand');
      parent.setChildInSlot('leftHand', child);
      
      const detached = parent.unregisterSlot('leftHand');
      
      expect(detached).to.equal(child);
      expect(child.parent).to.be.null;
      expect(parent.hasSlot('leftHand')).to.be.false;
    });
  });
  
  describe('setChildInSlot / getChildInSlot', () => {
    it('should place child in slot', () => {
      const parent = new Entity();
      const child = new Entity();
      
      parent.registerSlot('leftHand');
      parent.setChildInSlot('leftHand', child);
      
      expect(parent.getChildInSlot('leftHand')).to.equal(child);
      expect(child.parent).to.equal(parent);
    });
    
    it('should throw when slot not registered', () => {
      const parent = new Entity();
      const child = new Entity();
      
      expect(() => parent.setChildInSlot('leftHand', child))
        .to.throw("not registered");
    });
    
    it('should replace existing child in slot', () => {
      const parent = new Entity();
      const child1 = new Entity();
      const child2 = new Entity();
      
      parent.registerSlot('leftHand');
      parent.setChildInSlot('leftHand', child1);
      parent.setChildInSlot('leftHand', child2);
      
      expect(parent.getChildInSlot('leftHand')).to.equal(child2);
      expect(child1.parent).to.be.null;
      expect(child2.parent).to.equal(parent);
    });
    
    it('should empty slot when setting null', () => {
      const parent = new Entity();
      const child = new Entity();
      
      parent.registerSlot('leftHand');
      parent.setChildInSlot('leftHand', child);
      parent.setChildInSlot('leftHand', null);
      
      expect(parent.getChildInSlot('leftHand')).to.be.null;
      expect(child.parent).to.be.null;
    });
    
    it('should check if slot is occupied', () => {
      const parent = new Entity();
      const child = new Entity();
      
      parent.registerSlot('leftHand');
      
      expect(parent.isSlotOccupied('leftHand')).to.be.false;
      
      parent.setChildInSlot('leftHand', child);
      
      expect(parent.isSlotOccupied('leftHand')).to.be.true;
    });
    
    it('should get slot for child', () => {
      const parent = new Entity();
      const child = new Entity();
      
      parent.registerSlot('leftHand');
      parent.setChildInSlot('leftHand', child);
      
      expect(parent.getSlotForChild(child)).to.equal('leftHand');
    });
  });
  
  describe('getSlotMap', () => {
    it('should return map of occupied slots only', () => {
      const parent = new Entity();
      const child1 = new Entity();
      const child2 = new Entity();
      
      parent.registerSlot('leftHand');
      parent.registerSlot('rightHand');
      parent.registerSlot('belt_0');
      
      parent.setChildInSlot('leftHand', child1);
      parent.setChildInSlot('belt_0', child2);
      
      const slotMap = parent.getSlotMap();
      
      // Only occupied slots are in the map
      expect(slotMap.size).to.equal(2);
      expect(slotMap.get('leftHand')).to.equal(child1);
      expect(slotMap.get('rightHand')).to.be.undefined; // Empty slot not in map
      expect(slotMap.get('belt_0')).to.equal(child2);
    });
  });
  
  describe('Graph Events', () => {
    let world: World;
    let capturedEvents: BaseEvent[];
    
    beforeEach(() => {
      world = new World();
      capturedEvents = [];
      
      // Capture events
      world.on(ChildAddedEvent, (e) => capturedEvents.push(e));
      world.on(ChildRemovedEvent, (e) => capturedEvents.push(e));
      world.on(SlotDetachEvent, (e) => capturedEvents.push(e));
    });
    
    it('should emit ChildAddedEvent when placing in slot', () => {
      const parentEntity = new Entity();
      const childEntity = new Entity();
      
      world.createEntity(parentEntity);
      world.createEntity(childEntity); // Child also needs to be in world for events
      
      parentEntity.registerSlot('leftHand');
      parentEntity.setChildInSlot('leftHand', childEntity);
      
      const addedEvents = capturedEvents.filter(e => e instanceof ChildAddedEvent);
      expect(addedEvents.length).to.be.greaterThan(0);
      
      // Find the slot-related event
      const slotEvent = addedEvents.find(e => (e as ChildAddedEvent).slotId === 'leftHand') as ChildAddedEvent;
      expect(slotEvent).to.exist;
      expect(slotEvent.parent).to.equal(parentEntity);
      expect(slotEvent.child).to.equal(childEntity);
      expect(slotEvent.slotId).to.equal('leftHand');
    });
    
    it('should emit ChildRemovedEvent when removing from slot', () => {
      const parentEntity = new Entity();
      const childEntity = new Entity();
      
      world.createEntity(parentEntity);
      world.createEntity(childEntity);
      
      parentEntity.registerSlot('leftHand');
      parentEntity.setChildInSlot('leftHand', childEntity);
      capturedEvents = []; // Clear the added event
      
      parentEntity.setChildInSlot('leftHand', null);
      
      const removedEvents = capturedEvents.filter(e => e instanceof ChildRemovedEvent);
      expect(removedEvents.length).to.be.greaterThan(0);
      
      const slotEvent = removedEvents.find(e => (e as ChildRemovedEvent).slotId === 'leftHand') as ChildRemovedEvent;
      expect(slotEvent).to.exist;
      expect(slotEvent.formerParent).to.equal(parentEntity);
      expect(slotEvent.child).to.equal(childEntity);
      expect(slotEvent.slotId).to.equal('leftHand');
    });
    
    it('should emit SlotDetachEvent when unregistering occupied slot', () => {
      const parentEntity = new Entity();
      const childEntity = new Entity();
      
      world.createEntity(parentEntity);
      world.createEntity(childEntity);
      
      parentEntity.registerSlot('leftHand');
      parentEntity.setChildInSlot('leftHand', childEntity);
      capturedEvents = []; // Clear previous events
      
      parentEntity.unregisterSlot('leftHand');
      
      const detachEvents = capturedEvents.filter(e => e instanceof SlotDetachEvent);
      expect(detachEvents.length).to.be.greaterThan(0);
      
      const event = detachEvents[0] as SlotDetachEvent;
      expect(event.formerParent).to.equal(parentEntity);
      expect(event.child).to.equal(childEntity);
      expect(event.slotId).to.equal('leftHand');
    });
  });
});

