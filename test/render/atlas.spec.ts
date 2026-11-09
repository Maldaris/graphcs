/**
 * Tests for sprite atlas system.
 */

import { expect } from 'chai';
import {
  SpriteAtlas,
  SpriteAtlasRegistry,
  defineState,
  SPRITE_ATLAS_KEY,
  SpriteAtlasClass,
  SpriteStateRef,
} from '../../src/render/atlas';

describe('SpriteAtlasRegistry', () => {
  afterEach(() => {
    // Note: We don't clear the registry since decorators register at load time
    // and clearing would break other tests
  });

  describe('@SpriteAtlas decorator', () => {
    it('should set metadata on decorated class', () => {
      @SpriteAtlas({ assetPath: 'test/asset.png', frameWidth: 32, frameHeight: 32 })
      class TestAtlas {}

      const metadata = Reflect.getMetadata(SPRITE_ATLAS_KEY, TestAtlas);
      expect(metadata).to.exist;
      expect(metadata.assetPath).to.equal('test/asset.png');
      expect(metadata.frameWidth).to.equal(32);
      expect(metadata.frameHeight).to.equal(32);
    });

    it('should register decorated class in registry', () => {
      @SpriteAtlas({ assetPath: 'another/test.png' })
      class AnotherTestAtlas {}

      expect(SpriteAtlasRegistry.isRegistered(AnotherTestAtlas as SpriteAtlasClass)).to.be.true;
    });
  });

  describe('getAssetPath', () => {
    it('should return asset path for registered atlas', () => {
      @SpriteAtlas({ assetPath: 'sprites/character.png' })
      class CharacterAtlas {}

      const path = SpriteAtlasRegistry.getAssetPath(CharacterAtlas as SpriteAtlasClass);
      expect(path).to.equal('sprites/character.png');
    });

    it('should return undefined for unregistered atlas', () => {
      class UnregisteredAtlas {}
      const path = SpriteAtlasRegistry.getAssetPath(UnregisteredAtlas as SpriteAtlasClass);
      expect(path).to.be.undefined;
    });
  });

  describe('get', () => {
    it('should return full options for registered atlas', () => {
      @SpriteAtlas({ assetPath: 'test.png', frameWidth: 16, frameHeight: 16 })
      class OptionsTestAtlas {}

      const options = SpriteAtlasRegistry.get(OptionsTestAtlas as SpriteAtlasClass);
      expect(options).to.exist;
      expect(options!.assetPath).to.equal('test.png');
      expect(options!.frameWidth).to.equal(16);
      expect(options!.frameHeight).to.equal(16);
    });
  });
});

describe('defineState', () => {
  it('should create frozen SpriteStateRef', () => {
    const state = defineState('idle', {
      frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
      directions: 4,
    });

    expect(state.stateName).to.equal('idle');
    expect(state.directions).to.equal(4);
    expect(state.frames).to.have.length(1);
    expect(Object.isFrozen(state)).to.be.true;
    expect(Object.isFrozen(state.frames)).to.be.true;
  });

  it('should default to 1 direction if not specified', () => {
    const state = defineState('static', {
      frames: [{ region: { x: 0, y: 0, w: 16, h: 16 } }],
    });

    expect(state.directions).to.equal(1);
  });

  it('should preserve frame data correctly', () => {
    const state = defineState('walk', {
      frames: [
        { region: { x: 0, y: 0, w: 32, h: 32 }, delay: 100 },
        { region: { x: 32, y: 0, w: 32, h: 32 }, delay: 150 },
        { region: { x: 64, y: 0, w: 32, h: 32 } },
      ],
      directions: 8,
    });

    expect(state.frames).to.have.length(3);
    expect(state.frames[0].region.x).to.equal(0);
    expect(state.frames[0].delay).to.equal(100);
    expect(state.frames[1].region.x).to.equal(32);
    expect(state.frames[1].delay).to.equal(150);
    expect(state.frames[2].region.x).to.equal(64);
    expect(state.frames[2].delay).to.be.undefined;
  });
});

describe('Atlas with static states', () => {
  @SpriteAtlas({ assetPath: 'character.png' })
  class CharacterTestAtlas {
    static readonly idle = defineState('idle', {
      frames: [
        { region: { x: 0, y: 0, w: 32, h: 32 }, delay: 200 },
        { region: { x: 32, y: 0, w: 32, h: 32 }, delay: 200 },
      ],
      directions: 4,
    });

    static readonly walk = defineState('walk', {
      frames: [
        { region: { x: 0, y: 32, w: 32, h: 32 } },
        { region: { x: 32, y: 32, w: 32, h: 32 } },
      ],
      directions: 4,
    });
  }

  it('should have accessible static states', () => {
    expect(CharacterTestAtlas.idle).to.exist;
    expect(CharacterTestAtlas.idle.stateName).to.equal('idle');
    expect(CharacterTestAtlas.walk).to.exist;
    expect(CharacterTestAtlas.walk.stateName).to.equal('walk');
  });

  it('should have correct frame data on states', () => {
    expect(CharacterTestAtlas.idle.frames).to.have.length(2);
    expect(CharacterTestAtlas.idle.directions).to.equal(4);
    expect(CharacterTestAtlas.walk.frames).to.have.length(2);
  });
});

