/**
 * Tests for UI component registry.
 */

import { expect } from 'chai';
import { UIComponentRegistry, UIComponentFactory } from '../../src/render/registry';
import type { Entity } from '../../src/core/Entity';

describe('UIComponentRegistry', () => {
  beforeEach(() => {
    UIComponentRegistry.clear();
  });

  // Mock React components (just functions for testing)
  const MockNameplate: UIComponentFactory<{ name: string }> = (() => null) as unknown as UIComponentFactory<{
    name: string;
  }>;

  const MockHealthBar: UIComponentFactory<{ health: number; maxHealth: number }> = (() =>
    null) as unknown as UIComponentFactory<{ health: number; maxHealth: number }>;

  describe('register', () => {
    it('should register a component by ID', () => {
      UIComponentRegistry.register('Nameplate', MockNameplate);

      expect(UIComponentRegistry.has('Nameplate')).to.be.true;
    });

    it('should overwrite existing component with same ID', () => {
      const Component1: UIComponentFactory = (() => null) as unknown as UIComponentFactory;
      const Component2: UIComponentFactory = (() => null) as unknown as UIComponentFactory;

      UIComponentRegistry.register('Test', Component1);
      UIComponentRegistry.register('Test', Component2);

      expect(UIComponentRegistry.get('Test')).to.equal(Component2);
    });
  });

  describe('get', () => {
    it('should return registered component', () => {
      UIComponentRegistry.register('Nameplate', MockNameplate);

      const component = UIComponentRegistry.get<{ name: string }>('Nameplate');
      expect(component).to.equal(MockNameplate);
    });

    it('should return undefined for unregistered ID', () => {
      const component = UIComponentRegistry.get('Unknown');
      expect(component).to.be.undefined;
    });
  });

  describe('has', () => {
    it('should return true for registered component', () => {
      UIComponentRegistry.register('Nameplate', MockNameplate);
      expect(UIComponentRegistry.has('Nameplate')).to.be.true;
    });

    it('should return false for unregistered component', () => {
      expect(UIComponentRegistry.has('Unknown')).to.be.false;
    });
  });

  describe('getRegisteredIds', () => {
    it('should return empty array when no components registered', () => {
      expect(UIComponentRegistry.getRegisteredIds()).to.deep.equal([]);
    });

    it('should return all registered IDs', () => {
      UIComponentRegistry.register('Nameplate', MockNameplate);
      UIComponentRegistry.register('HealthBar', MockHealthBar);

      const ids = UIComponentRegistry.getRegisteredIds();
      expect(ids).to.include('Nameplate');
      expect(ids).to.include('HealthBar');
      expect(ids).to.have.length(2);
    });
  });

  describe('unregister', () => {
    it('should remove registered component', () => {
      UIComponentRegistry.register('Nameplate', MockNameplate);
      const result = UIComponentRegistry.unregister('Nameplate');

      expect(result).to.be.true;
      expect(UIComponentRegistry.has('Nameplate')).to.be.false;
    });

    it('should return false for non-existent component', () => {
      const result = UIComponentRegistry.unregister('Unknown');
      expect(result).to.be.false;
    });
  });

  describe('clear', () => {
    it('should remove all components', () => {
      UIComponentRegistry.register('Nameplate', MockNameplate);
      UIComponentRegistry.register('HealthBar', MockHealthBar);

      UIComponentRegistry.clear();

      expect(UIComponentRegistry.getRegisteredIds()).to.have.length(0);
    });
  });
});

