/**
 * Tests for render layer system.
 */

import { expect } from 'chai';
import {
  RenderLayer,
  RenderLayerRegistry,
  RenderLayerClass,
  BackgroundLayer,
  TerrainLayer,
  EntityLayer,
  EffectsLayer,
  UIWorldLayer,
  UIScreenLayer,
  RENDER_LAYER_KEY,
} from '../../src/render/layers';

describe('RenderLayerRegistry', () => {
  // Note: Built-in layers are registered at module load time via decorators

  describe('built-in layers', () => {
    it('should have BackgroundLayer registered with order 0', () => {
      expect(RenderLayerRegistry.isRegistered(BackgroundLayer)).to.be.true;
      expect(RenderLayerRegistry.getOrder(BackgroundLayer)).to.equal(0);
    });

    it('should have TerrainLayer registered with order 100', () => {
      expect(RenderLayerRegistry.isRegistered(TerrainLayer)).to.be.true;
      expect(RenderLayerRegistry.getOrder(TerrainLayer)).to.equal(100);
    });

    it('should have EntityLayer registered with order 200', () => {
      expect(RenderLayerRegistry.isRegistered(EntityLayer)).to.be.true;
      expect(RenderLayerRegistry.getOrder(EntityLayer)).to.equal(200);
    });

    it('should have EffectsLayer registered with order 300', () => {
      expect(RenderLayerRegistry.isRegistered(EffectsLayer)).to.be.true;
      expect(RenderLayerRegistry.getOrder(EffectsLayer)).to.equal(300);
    });

    it('should have UIWorldLayer registered with order 400', () => {
      expect(RenderLayerRegistry.isRegistered(UIWorldLayer)).to.be.true;
      expect(RenderLayerRegistry.getOrder(UIWorldLayer)).to.equal(400);
    });

    it('should have UIScreenLayer registered with order 500', () => {
      expect(RenderLayerRegistry.isRegistered(UIScreenLayer)).to.be.true;
      expect(RenderLayerRegistry.getOrder(UIScreenLayer)).to.equal(500);
    });
  });

  describe('getSortedLayers', () => {
    it('should return layers in ascending order', () => {
      const sorted = RenderLayerRegistry.getSortedLayers();
      expect(sorted.length).to.be.greaterThanOrEqual(6); // At least the built-in layers

      // Verify order
      let lastOrder = -Infinity;
      for (const layer of sorted) {
        const order = RenderLayerRegistry.getOrder(layer);
        expect(order).to.be.greaterThanOrEqual(lastOrder);
        lastOrder = order;
      }
    });

    it('should have BackgroundLayer first and UIScreenLayer last (among built-ins)', () => {
      const sorted = RenderLayerRegistry.getSortedLayers();
      const backgroundIdx = sorted.indexOf(BackgroundLayer);
      const uiScreenIdx = sorted.indexOf(UIScreenLayer);

      expect(backgroundIdx).to.be.lessThan(uiScreenIdx);
    });
  });

  describe('getOptions', () => {
    it('should return options for registered layers', () => {
      const options = RenderLayerRegistry.getOptions(EntityLayer);
      expect(options).to.exist;
      expect(options!.order).to.equal(200);
    });

    it('should return undefined for unregistered layers', () => {
      class UnregisteredLayer {}
      const options = RenderLayerRegistry.getOptions(UnregisteredLayer as RenderLayerClass);
      expect(options).to.be.undefined;
    });
  });

  describe('@RenderLayer decorator', () => {
    it('should set metadata on decorated class', () => {
      @RenderLayer({ order: 999 })
      class TestLayer {}

      const metadata = Reflect.getMetadata(RENDER_LAYER_KEY, TestLayer);
      expect(metadata).to.exist;
      expect(metadata.order).to.equal(999);
    });

    it('should register decorated class in registry', () => {
      @RenderLayer({ order: 1000 })
      class AnotherTestLayer {}

      expect(RenderLayerRegistry.isRegistered(AnotherTestLayer as RenderLayerClass)).to.be.true;
    });
  });
});

