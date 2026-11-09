/**
 * Tests for render/types.ts
 */

import { expect } from 'chai';
import {
  BlendMode,
  SpriteDirection,
  ColorRGBA,
  Transform2D,
  DEFAULT_TRANSFORM_2D,
  PixelRegion,
} from '../../src/render/types';

describe('Render Types', () => {
  describe('BlendMode enum', () => {
    it('should have all expected blend modes', () => {
      expect(BlendMode.NORMAL).to.equal('normal');
      expect(BlendMode.MULTIPLY).to.equal('multiply');
      expect(BlendMode.SCREEN).to.equal('screen');
      expect(BlendMode.OVERLAY).to.equal('overlay');
      expect(BlendMode.ADD).to.equal('add');
      expect(BlendMode.SUBTRACT).to.equal('subtract');
    });
  });

  describe('SpriteDirection enum', () => {
    it('should have correct direction values (BYOND/DMI ordering)', () => {
      expect(SpriteDirection.SOUTH).to.equal(0);
      expect(SpriteDirection.NORTH).to.equal(1);
      expect(SpriteDirection.EAST).to.equal(2);
      expect(SpriteDirection.WEST).to.equal(3);
      expect(SpriteDirection.SOUTHEAST).to.equal(4);
      expect(SpriteDirection.SOUTHWEST).to.equal(5);
      expect(SpriteDirection.NORTHEAST).to.equal(6);
      expect(SpriteDirection.NORTHWEST).to.equal(7);
    });
  });

  describe('DEFAULT_TRANSFORM_2D', () => {
    it('should be identity transform with centered origin', () => {
      expect(DEFAULT_TRANSFORM_2D.translateX).to.equal(0);
      expect(DEFAULT_TRANSFORM_2D.translateY).to.equal(0);
      expect(DEFAULT_TRANSFORM_2D.rotation).to.equal(0);
      expect(DEFAULT_TRANSFORM_2D.scaleX).to.equal(1);
      expect(DEFAULT_TRANSFORM_2D.scaleY).to.equal(1);
      expect(DEFAULT_TRANSFORM_2D.skewX).to.equal(0);
      expect(DEFAULT_TRANSFORM_2D.skewY).to.equal(0);
      expect(DEFAULT_TRANSFORM_2D.originX).to.equal(0.5);
      expect(DEFAULT_TRANSFORM_2D.originY).to.equal(0.5);
    });

    it('should be frozen (immutable)', () => {
      // Attempting to modify should either throw or silently fail
      const originalX = DEFAULT_TRANSFORM_2D.translateX;
      try {
        (DEFAULT_TRANSFORM_2D as Transform2D).translateX = 100;
      } catch {
        // Expected in strict mode
      }
      // Value should be unchanged
      expect(DEFAULT_TRANSFORM_2D.translateX).to.equal(originalX);
    });
  });

  describe('ColorRGBA type', () => {
    it('should accept valid color values', () => {
      const color: ColorRGBA = { r: 1.0, g: 0.5, b: 0.0, a: 0.8 };
      expect(color.r).to.equal(1.0);
      expect(color.g).to.equal(0.5);
      expect(color.b).to.equal(0.0);
      expect(color.a).to.equal(0.8);
    });
  });

  describe('PixelRegion type', () => {
    it('should define rectangular regions', () => {
      const region: PixelRegion = { x: 32, y: 64, w: 32, h: 32 };
      expect(region.x).to.equal(32);
      expect(region.y).to.equal(64);
      expect(region.w).to.equal(32);
      expect(region.h).to.equal(32);
    });
  });
});

