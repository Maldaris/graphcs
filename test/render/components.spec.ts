/**
 * Tests for render components.
 */

import { expect } from 'chai';
import {
  SpriteLayerComponent,
  SpriteLayerBuilder,
  CompositeStructureComponent,
  RenderLayerComponent,
  RenderTransformComponent,
  AnimationStateComponent,
  AppearanceLookupComponent,
  UVMappingComponent,
  UIRenderableComponent,
  SpriteLayerClass,
} from '../../src/render/components';
import { EntityLayer, EffectsLayer, UIWorldLayer } from '../../src/render/layers';
import { BlendMode, SpriteDirection, DEFAULT_TRANSFORM_2D } from '../../src/render/types';
import { SpriteAtlas, defineState, SpriteAtlasClass } from '../../src/render/atlas';
import { DirtyFlag } from '../../src/core/DirtyFlag';

// Test fixtures
@SpriteAtlas({ assetPath: 'test/body.png' })
class TestBodyAtlas {
  static readonly idle = defineState('idle', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
    directions: 4,
  });
}

@SpriteAtlas({ assetPath: 'test/skin.png' })
class TestSkinAtlas {}

@SpriteAtlas({ assetPath: 'test/skin-alt.png' })
class TestAltSkinAtlas {}

// Test sprite layer implementations
class TestBodyLayer extends SpriteLayerComponent {
  static Builder = class TestBodyLayerBuilder extends SpriteLayerBuilder<TestBodyLayer> {
    static override create(): TestBodyLayerBuilder {
      return new TestBodyLayerBuilder();
    }
    build(): TestBodyLayer {
      return new TestBodyLayer(...this._buildArgs());
    }
  };
}

class TestHairLayer extends SpriteLayerComponent {
  static Builder = class TestHairLayerBuilder extends SpriteLayerBuilder<TestHairLayer> {
    static override create(): TestHairLayerBuilder {
      return new TestHairLayerBuilder();
    }
    build(): TestHairLayer {
      return new TestHairLayer(...this._buildArgs());
    }
  };
}

class TestWeaponLayer extends SpriteLayerComponent {
  static Builder = class TestWeaponLayerBuilder extends SpriteLayerBuilder<TestWeaponLayer> {
    static override create(): TestWeaponLayerBuilder {
      return new TestWeaponLayerBuilder();
    }
    build(): TestWeaponLayer {
      return new TestWeaponLayer(...this._buildArgs());
    }
  };
}

describe('SpriteLayerComponent', () => {
  describe('static dirtyFlag', () => {
    it('should be APPEARANCE', () => {
      expect(SpriteLayerComponent.dirtyFlag).to.equal(DirtyFlag.APPEARANCE);
    });
  });

  describe('concrete layer with builder', () => {
    it('should build with required fields', () => {
      const layer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      expect(layer).to.be.instanceOf(TestBodyLayer);
      expect(layer.atlas).to.equal(TestBodyAtlas);
      expect(layer.state).to.equal(TestBodyAtlas.idle);
      expect(layer.frameIndex).to.equal(0);
      expect(layer.direction).to.equal(SpriteDirection.SOUTH);
      expect(layer.blendMode).to.equal(BlendMode.NORMAL);
      expect(layer.opacity).to.equal(1.0);
    });

    it('should build with all optional fields', () => {
      const tint = { r: 1, g: 0, b: 0, a: 0.5 };
      const transform = { ...DEFAULT_TRANSFORM_2D, translateX: 10, translateY: 20 };

      const layer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .withFrame(2)
        .withDirection(SpriteDirection.NORTH)
        .withBlendMode(BlendMode.MULTIPLY)
        .withTint(tint)
        .withOpacity(0.8)
        .withLocalTransform(transform)
        .build();

      expect(layer.frameIndex).to.equal(2);
      expect(layer.direction).to.equal(SpriteDirection.NORTH);
      expect(layer.blendMode).to.equal(BlendMode.MULTIPLY);
      expect(layer.tint).to.deep.equal(tint);
      expect(layer.opacity).to.equal(0.8);
      expect(layer.localTransform.translateX).to.equal(10);
    });
  });

  describe('getFrameRegion', () => {
    it('should return frame region for current frameIndex', () => {
      const layer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .withFrame(0)
        .build();

      const region = layer.getFrameRegion();
      expect(region.x).to.equal(0);
      expect(region.y).to.equal(0);
      expect(region.w).to.equal(32);
      expect(region.h).to.equal(32);
    });

    it('should wrap frameIndex if exceeds frame count', () => {
      const layer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .withFrame(5) // Only 1 frame, should wrap to 0
        .build();

      const region = layer.getFrameRegion();
      expect(region.x).to.equal(0); // Wrapped to frame 0
    });

    it('should account for direction with directional sprites', () => {
      // Create a state with 4 directions, 2 frames each (8 frames total)
      const directionalState = defineState('directional', {
        frames: [
          { region: { x: 0, y: 0, w: 32, h: 32 } }, // dir 0, frame 0
          { region: { x: 32, y: 0, w: 32, h: 32 } }, // dir 0, frame 1
          { region: { x: 64, y: 0, w: 32, h: 32 } }, // dir 1, frame 0
          { region: { x: 96, y: 0, w: 32, h: 32 } }, // dir 1, frame 1
          { region: { x: 0, y: 32, w: 32, h: 32 } }, // dir 2, frame 0
          { region: { x: 32, y: 32, w: 32, h: 32 } }, // dir 2, frame 1
          { region: { x: 64, y: 32, w: 32, h: 32 } }, // dir 3, frame 0
          { region: { x: 96, y: 32, w: 32, h: 32 } }, // dir 3, frame 1
        ],
        directions: 4,
      });

      // Direction 0 (SOUTH), frame 0 should be frame index 0
      const layer0 = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(directionalState)
        .withFrame(0)
        .withDirection(SpriteDirection.SOUTH) // dir 0
        .build();
      expect(layer0.getFrameRegion().x).to.equal(0);

      // Direction 0 (SOUTH), frame 1 should be frame index 1
      const layer1 = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(directionalState)
        .withFrame(1)
        .withDirection(SpriteDirection.SOUTH) // dir 0
        .build();
      expect(layer1.getFrameRegion().x).to.equal(32);

      // Direction 1 (NORTH), frame 0 should be frame index 2
      const layer2 = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(directionalState)
        .withFrame(0)
        .withDirection(SpriteDirection.NORTH) // dir 1
        .build();
      expect(layer2.getFrameRegion().x).to.equal(64);

      // Direction 2 (EAST), frame 1 should be frame index 5
      const layer3 = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(directionalState)
        .withFrame(1)
        .withDirection(SpriteDirection.EAST) // dir 2
        .build();
      expect(layer3.getFrameRegion().x).to.equal(32);
      expect(layer3.getFrameRegion().y).to.equal(32);
    });

    it('should handle single direction sprites', () => {
      const singleDirState = defineState('single', {
        frames: [
          { region: { x: 0, y: 0, w: 16, h: 16 } },
          { region: { x: 16, y: 0, w: 16, h: 16 } },
        ],
        directions: 1,
      });

      // Direction should be ignored for single-direction sprites
      const layer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(singleDirState)
        .withFrame(1)
        .withDirection(SpriteDirection.NORTH) // Should be ignored
        .build();

      expect(layer.getFrameRegion().x).to.equal(16);
    });
  });

  describe('getFramesPerDirection', () => {
    it('should return frame count for single-direction sprites', () => {
      const state = defineState('single', {
        frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }, { region: { x: 32, y: 0, w: 32, h: 32 } }],
        directions: 1,
      });

      const layer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(state)
        .build();

      expect(layer.getFramesPerDirection()).to.equal(2);
    });

    it('should divide frames by directions for multi-directional sprites', () => {
      const state = defineState('multi', {
        frames: Array(8)
          .fill(null)
          .map((_, i) => ({ region: { x: i * 32, y: 0, w: 32, h: 32 } })),
        directions: 4,
      });

      const layer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(state)
        .build();

      expect(layer.getFramesPerDirection()).to.equal(2); // 8 frames / 4 directions
    });
  });
});

// Test attachment slots
const TestSlots = {
  Body: { name: 'Body', defaultOffset: { x: 0, y: 0 }, zOrder: 0 },
  Hair: { name: 'Hair', defaultOffset: { x: 0, y: -4 }, zOrder: 10 },
  Weapon: { name: 'Weapon', defaultOffset: { x: 8, y: 0 }, zOrder: 20 },
} as const;

describe('CompositeStructureComponent', () => {
  describe('Builder', () => {
    it('should build empty by default', () => {
      const composite = CompositeStructureComponent.Builder.create().build();

      expect(composite.hasAttachments()).to.be.false;
      expect(composite.getAttachmentCount()).to.equal(0);
    });

    it('should build with attachments', () => {
      const bodyLayer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();
      const hairLayer = TestHairLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      const composite = CompositeStructureComponent.Builder.create()
        .withAttachment(TestSlots.Body, bodyLayer)
        .withAttachment(TestSlots.Hair, hairLayer)
        .build();

      expect(composite.hasAttachments()).to.be.true;
      expect(composite.getAttachmentCount()).to.equal(2);
      expect(composite.getAttachments(TestSlots.Body)).to.have.length(1);
      expect(composite.getAttachments(TestSlots.Hair)).to.have.length(1);
    });

    it('should stack multiple layers on same slot', () => {
      const weapon1 = TestWeaponLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();
      const weapon2 = TestWeaponLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      const composite = CompositeStructureComponent.Builder.create()
        .withAttachment(TestSlots.Weapon, weapon1)
        .withAttachment(TestSlots.Weapon, weapon2)
        .build();

      expect(composite.getAttachments(TestSlots.Weapon)).to.have.length(2);
      expect(composite.getAttachmentCount()).to.equal(2);
    });
  });

  describe('attachTo and detach', () => {
    it('should attach layers to slots', () => {
      const composite = CompositeStructureComponent.Builder.create().build();
      const bodyLayer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      composite.attachTo(TestSlots.Body, bodyLayer);

      expect(composite.hasAttachments()).to.be.true;
      expect(composite.getAttachments(TestSlots.Body)).to.include(bodyLayer);
    });

    it('should detach specific layer by reference', () => {
      const composite = CompositeStructureComponent.Builder.create().build();
      const weapon1 = TestWeaponLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();
      const weapon2 = TestWeaponLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      composite.attachTo(TestSlots.Weapon, weapon1);
      composite.attachTo(TestSlots.Weapon, weapon2);
      expect(composite.getAttachments(TestSlots.Weapon)).to.have.length(2);

      const removed = composite.detach(TestSlots.Weapon, weapon1);
      expect(removed).to.be.true;
      expect(composite.getAttachments(TestSlots.Weapon)).to.have.length(1);
      expect(composite.getAttachments(TestSlots.Weapon)).to.include(weapon2);
    });

    it('should return false when detaching non-existent layer', () => {
      const composite = CompositeStructureComponent.Builder.create().build();
      const weapon = TestWeaponLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      const removed = composite.detach(TestSlots.Weapon, weapon);
      expect(removed).to.be.false;
    });

    it('should detach all layers from slot', () => {
      const composite = CompositeStructureComponent.Builder.create().build();
      const weapon1 = TestWeaponLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();
      const weapon2 = TestWeaponLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      composite.attachTo(TestSlots.Weapon, weapon1);
      composite.attachTo(TestSlots.Weapon, weapon2);
      composite.detachAll(TestSlots.Weapon);

      expect(composite.getAttachments(TestSlots.Weapon)).to.have.length(0);
    });
  });

  describe('slot metadata', () => {
    it('should track slot metadata for rendering', () => {
      const composite = CompositeStructureComponent.Builder.create().build();
      const bodyLayer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      composite.attachTo(TestSlots.Body, bodyLayer);

      const metadata = composite.getSlotMetadata('Body');
      expect(metadata).to.deep.equal(TestSlots.Body);
    });

    it('should return undefined for unknown slot', () => {
      const composite = CompositeStructureComponent.Builder.create().build();

      const metadata = composite.getSlotMetadata('Unknown');
      expect(metadata).to.be.undefined;
    });
  });

  describe('getAttachedLayersMap', () => {
    it('should return map for iteration', () => {
      const bodyLayer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();
      const hairLayer = TestHairLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      const composite = CompositeStructureComponent.Builder.create()
        .withAttachment(TestSlots.Body, bodyLayer)
        .withAttachment(TestSlots.Hair, hairLayer)
        .build();

      const map = composite.getAttachedLayersMap();
      expect(map.size).to.equal(2);
      expect(map.has('Body')).to.be.true;
      expect(map.has('Hair')).to.be.true;
    });
  });

  describe('fromData', () => {
    it('should reconstruct from data', () => {
      const bodyLayer = TestBodyLayer.Builder.create()
        .withAtlas(TestBodyAtlas as unknown as SpriteAtlasClass)
        .withState(TestBodyAtlas.idle)
        .build();

      const attachedLayers = new Map<string, SpriteLayerComponent[]>();
      attachedLayers.set('Body', [bodyLayer]);

      const slotMetadata = new Map();
      slotMetadata.set('Body', TestSlots.Body);

      const composite = CompositeStructureComponent.Builder.fromData({
        _attachedLayers: attachedLayers,
        _slotMetadata: slotMetadata,
      }).build();

      expect(composite.hasAttachments()).to.be.true;
      expect(composite.getAttachments(TestSlots.Body)).to.have.length(1);
    });
  });
});

describe('RenderLayerComponent', () => {
  describe('Builder', () => {
    it('should default to EntityLayer', () => {
      const component = RenderLayerComponent.Builder.create().withZIndex(0).build();

      expect(component.layer).to.equal(EntityLayer);
    });

    it('should accept custom layer', () => {
      const component = RenderLayerComponent.Builder.create().withLayer(EffectsLayer).withZIndex(50).build();

      expect(component.layer).to.equal(EffectsLayer);
      expect(component.zIndex).to.equal(50);
    });
  });

  describe('fromData', () => {
    it('should reconstruct from data', () => {
      const component = RenderLayerComponent.Builder.fromData({
        layer: UIWorldLayer,
        zIndex: 100,
      }).build();

      expect(component.layer).to.equal(UIWorldLayer);
      expect(component.zIndex).to.equal(100);
    });
  });
});

describe('RenderTransformComponent', () => {
  describe('Builder', () => {
    it('should default to identity transform', () => {
      const component = RenderTransformComponent.Builder.create().build();

      expect(component.transform.translateX).to.equal(0);
      expect(component.transform.scaleX).to.equal(1);
      expect(component.transform.originX).to.equal(0.5);
    });

    it('should apply translate', () => {
      const component = RenderTransformComponent.Builder.create().withTranslate(100, 200).build();

      expect(component.transform.translateX).to.equal(100);
      expect(component.transform.translateY).to.equal(200);
    });

    it('should apply scale', () => {
      const component = RenderTransformComponent.Builder.create().withScale(2, 3).build();

      expect(component.transform.scaleX).to.equal(2);
      expect(component.transform.scaleY).to.equal(3);
    });

    it('should apply uniform scale', () => {
      const component = RenderTransformComponent.Builder.create().withScale(2).build();

      expect(component.transform.scaleX).to.equal(2);
      expect(component.transform.scaleY).to.equal(2);
    });

    it('should apply rotation', () => {
      const component = RenderTransformComponent.Builder.create().withRotation(Math.PI / 4).build();

      expect(component.transform.rotation).to.equal(Math.PI / 4);
    });

    it('should apply skew', () => {
      const component = RenderTransformComponent.Builder.create().withSkew(0.1, 0.2).build();

      expect(component.transform.skewX).to.equal(0.1);
      expect(component.transform.skewY).to.equal(0.2);
    });

    it('should apply origin', () => {
      const component = RenderTransformComponent.Builder.create().withOrigin(0, 1).build();

      expect(component.transform.originX).to.equal(0);
      expect(component.transform.originY).to.equal(1);
    });

    it('should chain multiple transforms', () => {
      const component = RenderTransformComponent.Builder.create()
        .withTranslate(10, 20)
        .withScale(2)
        .withRotation(Math.PI)
        .withOrigin(0.5, 0.5)
        .build();

      expect(component.transform.translateX).to.equal(10);
      expect(component.transform.scaleX).to.equal(2);
      expect(component.transform.rotation).to.equal(Math.PI);
    });
  });
});

describe('AnimationStateComponent', () => {
  describe('Builder', () => {
    it('should build with minimal config', () => {
      const state = AnimationStateComponent.Builder.create().withClipId('walk').build();

      expect(state.clipId).to.equal('walk');
      expect(state.currentFrame).to.equal(0);
      expect(state.playbackSpeed).to.equal(1.0);
      expect(state.isPlaying).to.be.true;
      expect(state.pendingTransition).to.be.undefined;
    });

    it('should build with all options', () => {
      const state = AnimationStateComponent.Builder.create()
        .withClipId('attack')
        .withCurrentFrame(5.5)
        .withPlaybackSpeed(2.0)
        .withIsPlaying(false)
        .withPendingTransition({
          toClipId: 'idle',
          waitForTag: 'can-interrupt',
          maxWaitFrames: 10,
          blendFrames: 3,
        })
        .build();

      expect(state.clipId).to.equal('attack');
      expect(state.currentFrame).to.equal(5.5);
      expect(state.playbackSpeed).to.equal(2.0);
      expect(state.isPlaying).to.be.false;
      expect(state.pendingTransition).to.exist;
      expect(state.pendingTransition!.toClipId).to.equal('idle');
      expect(state.pendingTransition!.waitForTag).to.equal('can-interrupt');
    });
  });

  describe('fromData', () => {
    it('should reconstruct from data', () => {
      const state = AnimationStateComponent.Builder.fromData({
        clipId: 'run',
        currentFrame: 3,
        playbackSpeed: 1.5,
        isPlaying: true,
      }).build();

      expect(state.clipId).to.equal('run');
      expect(state.currentFrame).to.equal(3);
      expect(state.playbackSpeed).to.equal(1.5);
    });
  });
});

describe('AppearanceLookupComponent', () => {
  describe('Builder', () => {
    it('should build with default lookup atlas', () => {
      const component = AppearanceLookupComponent.Builder.create()
        .withLookupAtlas(TestSkinAtlas as unknown as SpriteAtlasClass)
        .build();

      expect(component.lookupAtlas).to.equal(TestSkinAtlas);
      expect(component.variants.size).to.equal(0);
      expect(component.activeVariant).to.be.undefined;
    });

    it('should build with variants', () => {
      const component = AppearanceLookupComponent.Builder.create()
        .withLookupAtlas(TestSkinAtlas as unknown as SpriteAtlasClass)
        .withVariant('alt', TestAltSkinAtlas as unknown as SpriteAtlasClass)
        .withActiveVariant('alt')
        .build();

      expect(component.variants.has('alt')).to.be.true;
      expect(component.activeVariant).to.equal('alt');
    });
  });

  describe('getCurrentLookupAtlas', () => {
    it('should return default when no active variant', () => {
      const component = AppearanceLookupComponent.Builder.create()
        .withLookupAtlas(TestSkinAtlas as unknown as SpriteAtlasClass)
        .withVariant('alt', TestAltSkinAtlas as unknown as SpriteAtlasClass)
        .build();

      expect(component.getCurrentLookupAtlas()).to.equal(TestSkinAtlas);
    });

    it('should return variant when active', () => {
      const component = AppearanceLookupComponent.Builder.create()
        .withLookupAtlas(TestSkinAtlas as unknown as SpriteAtlasClass)
        .withVariant('alt', TestAltSkinAtlas as unknown as SpriteAtlasClass)
        .withActiveVariant('alt')
        .build();

      expect(component.getCurrentLookupAtlas()).to.equal(TestAltSkinAtlas);
    });

    it('should return default for unknown variant', () => {
      const component = AppearanceLookupComponent.Builder.create()
        .withLookupAtlas(TestSkinAtlas as unknown as SpriteAtlasClass)
        .withActiveVariant('nonexistent')
        .build();

      expect(component.getCurrentLookupAtlas()).to.equal(TestSkinAtlas);
    });
  });
});

describe('UVMappingComponent', () => {
  describe('Builder', () => {
    it('should build with map atlas', () => {
      const component = UVMappingComponent.Builder.create()
        .withMapAtlas(TestSkinAtlas as unknown as SpriteAtlasClass)
        .build();

      expect(component.mapAtlas).to.equal(TestSkinAtlas);
    });
  });

  describe('fromData', () => {
    it('should reconstruct from data', () => {
      const component = UVMappingComponent.Builder.fromData({
        mapAtlas: TestSkinAtlas as unknown as SpriteAtlasClass,
      }).build();

      expect(component.mapAtlas).to.equal(TestSkinAtlas);
    });
  });
});

describe('UIRenderableComponent', () => {
  describe('Builder', () => {
    it('should build with defaults', () => {
      const component = UIRenderableComponent.Builder.create().withUIComponentId('Nameplate').build();

      expect(component.uiComponentId).to.equal('Nameplate');
      expect(component.anchor.type).to.equal('world');
      expect(component.offset.x).to.equal(0);
      expect(component.offset.y).to.equal(0);
      expect(component.zIndex).to.equal(0);
    });

    it('should build with world anchor', () => {
      const component = UIRenderableComponent.Builder.create()
        .withUIComponentId('HealthBar')
        .withWorldAnchor(true)
        .withOffset({ x: 0, y: -16 })
        .withZIndex(50)
        .build();

      expect(component.anchor.type).to.equal('world');
      expect((component.anchor as { followEntity: boolean }).followEntity).to.be.true;
      expect(component.offset.y).to.equal(-16);
      expect(component.zIndex).to.equal(50);
    });

    it('should build with screen anchor', () => {
      const component = UIRenderableComponent.Builder.create()
        .withUIComponentId('Minimap')
        .withScreenAnchor('top-right')
        .build();

      expect(component.anchor.type).to.equal('screen');
      expect((component.anchor as { position: string }).position).to.equal('top-right');
    });
  });

  describe('fromData', () => {
    it('should reconstruct from data', () => {
      const component = UIRenderableComponent.Builder.fromData({
        uiComponentId: 'Dialog',
        anchor: { type: 'screen', position: 'center' },
        offset: { x: 10, y: 20 },
        zIndex: 1000,
      }).build();

      expect(component.uiComponentId).to.equal('Dialog');
      expect(component.anchor.type).to.equal('screen');
      expect(component.offset.x).to.equal(10);
      expect(component.zIndex).to.equal(1000);
    });
  });
});

