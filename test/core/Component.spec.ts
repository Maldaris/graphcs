import { describe, it } from 'mocha';
import { expect } from 'chai';
import { BaseComponent } from '@src/core/Component';
import { Entity } from '@src/core/Entity';
import { TestComponentBuilders } from '../../test/fixtures';

// Test classes for inheritance hierarchy tests
class ParentComponent extends BaseComponent {
  constructor(public parentValue: number) { super(); }
}

class ChildComponent extends ParentComponent {
  constructor(parentValue: number, public childValue: string) {
    super(parentValue);
  }
}

class GrandchildComponent extends ChildComponent {
  constructor(parentValue: number, childValue: string, public grandchildValue: boolean) {
    super(parentValue, childValue);
  }
}

describe('Component', () => {
  describe('BaseComponent', () => {
    it('should create a component with type derived from class name', () => {
      // BaseComponent's type is derived from the class name at runtime
      const component = new BaseComponent();
      expect(component.type).to.equal('BaseComponent');
    });
    
    it('should derive type from subclass name', () => {
      class TestPositionComponent extends BaseComponent {
        constructor(public x: number, public y: number) {
          super();
        }
      }
      
      const component = new TestPositionComponent(10, 20);
      expect((component as unknown as { type: string }).type).to.equal('TestPositionComponent');
      expect(component.x).to.equal(10);
      expect(component.y).to.equal(20);
    });
  });
  
  describe('Type Hierarchy', () => {
    it('should build type hierarchy for single-level inheritance', () => {
      const component = new ParentComponent(42);
      expect(component.type).to.equal('ParentComponent');
      expect(component.typeHierarchy).to.deep.equal(['ParentComponent']);
    });
    
    it('should build type hierarchy for two-level inheritance', () => {
      const component = new ChildComponent(42, 'test');
      expect(component.type).to.equal('ChildComponent');
      expect(component.typeHierarchy).to.include('ChildComponent');
      expect(component.typeHierarchy).to.include('ParentComponent');
    });
    
    it('should build type hierarchy for three-level inheritance', () => {
      const component = new GrandchildComponent(42, 'test', true);
      expect(component.type).to.equal('GrandchildComponent');
      expect(component.typeHierarchy).to.include('GrandchildComponent');
      expect(component.typeHierarchy).to.include('ChildComponent');
      expect(component.typeHierarchy).to.include('ParentComponent');
    });
    
    it('should NOT include BaseComponent in type hierarchy', () => {
      const component = new ParentComponent(42);
      expect(component.typeHierarchy).to.not.include('BaseComponent');
    });
  });
  
  describe('Polymorphic Entity Lookup', () => {
    it('should find child component when searching by parent type', () => {
      const entity = new Entity('test');
      const child = new ChildComponent(42, 'test');
      entity.addComponent(child);
      
      // Should find by exact type
      const foundByChild = entity.getComponent(ChildComponent);
      expect(foundByChild).to.equal(child);
      
      // Should find by parent type
      const foundByParent = entity.getComponent(ParentComponent);
      expect(foundByParent).to.equal(child);
    });
    
    it('should find grandchild component when searching by any ancestor type', () => {
      const entity = new Entity('test');
      const grandchild = new GrandchildComponent(42, 'test', true);
      entity.addComponent(grandchild);
      
      // Should find by exact type
      expect(entity.getComponent(GrandchildComponent)).to.equal(grandchild);
      
      // Should find by parent type
      expect(entity.getComponent(ChildComponent)).to.equal(grandchild);
      
      // Should find by grandparent type
      expect(entity.getComponent(ParentComponent)).to.equal(grandchild);
    });
    
    it('hasComponent should return true for any type in hierarchy', () => {
      const entity = new Entity('test');
      entity.addComponent(new GrandchildComponent(42, 'test', true));
      
      expect(entity.hasComponent(GrandchildComponent)).to.be.true;
      expect(entity.hasComponent(ChildComponent)).to.be.true;
      expect(entity.hasComponent(ParentComponent)).to.be.true;
    });
    
    it('should NOT find parent when only child is requested and entity has parent', () => {
      const entity = new Entity('test');
      entity.addComponent(new ParentComponent(42));
      
      // Should NOT find parent when searching for child
      expect(entity.getComponent(ChildComponent)).to.be.undefined;
      expect(entity.hasComponent(ChildComponent)).to.be.false;
    });
  });
  
  describe('TestComponentBuilders (test fixtures)', () => {
    it('should create a position component', () => {
      const position = TestComponentBuilders.position(10, 20).build();
      expect(position.type).to.equal('TestPositionComponent');
      expect(position.x).to.equal(10);
      expect(position.y).to.equal(20);
    });
    
    it('should create an atmosphere component', () => {
      const atmosphere = TestComponentBuilders.atmosphere(100, { oxygen: 20 }).build();
      expect(atmosphere.type).to.equal('TestAtmosphereComponent');
      expect(atmosphere.volume).to.equal(100);
      expect(atmosphere.gases.get('oxygen')).to.equal(20);
    });
    
    it('should create weapon components using the weapon builder', () => {
      const weaponComp = TestComponentBuilders.weapon(25, 10, 100).build();
      
      expect(weaponComp.type).to.equal('TestWeaponComponent');
      expect(weaponComp.damage).to.equal(25);
      expect(weaponComp.range).to.equal(10);
      expect(weaponComp.durability).to.equal(100);
    });
  });
});
