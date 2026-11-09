/**
 * Test fixtures for render module tests.
 * Contains example atlas classes, layer classes, and helper functions.
 */

import { SpriteAtlas, defineState, SpriteAtlasClass, SpriteStateRef } from '../../../src/render/atlas';
import { RenderLayer, RenderLayerClass } from '../../../src/render/layers';
import {
  SpriteLayerComponent,
  SpriteLayerBuilder,
  CompositeStructureComponent,
  RenderLayerComponent,
  RenderTransformComponent,
  AnimationStateComponent,
  AppearanceLookupComponent,
} from '../../../src/render/components';
import {
  AnimationClip,
  AnimationSampler,
  AnimationChannel,
  FrameTag,
  InterpolationMode,
  AnimatableProperty,
} from '../../../src/render/animation';
import { BlendMode, SpriteDirection } from '../../../src/render/types';
import { EntityLayer } from '../../../src/render/layers';

// ============================================
// Example Sprite Atlases
// ============================================

@SpriteAtlas({ assetPath: 'assets/test/character-body.png', frameWidth: 32, frameHeight: 32 })
export class CharacterBodyAtlas {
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
      { region: { x: 64, y: 32, w: 32, h: 32 } },
      { region: { x: 96, y: 32, w: 32, h: 32 } },
    ],
    directions: 4,
  });
}

@SpriteAtlas({ assetPath: 'assets/test/hair-styles.png' })
export class HairStylesAtlas {
  static readonly style01 = defineState('style-01', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
    directions: 4,
  });

  static readonly style02 = defineState('style-02', {
    frames: [{ region: { x: 32, y: 0, w: 32, h: 32 } }],
    directions: 4,
  });
}

@SpriteAtlas({ assetPath: 'assets/test/weapons.png' })
export class WeaponAtlas {
  static readonly sword = defineState('sword', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
    directions: 4,
  });
}

// UV mapping atlases for Astortion-style rendering
@SpriteAtlas({ assetPath: 'assets/test/body-uv.png' })
export class CharacterBodyUVAtlas {
  static readonly idle = defineState('idle', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
    directions: 4,
  });
}

@SpriteAtlas({ assetPath: 'assets/test/body-map.png' })
export class CharacterBodyMapAtlas {}

@SpriteAtlas({ assetPath: 'assets/test/skin-default.png' })
export class CharacterSkinDefaultAtlas {}

@SpriteAtlas({ assetPath: 'assets/test/skin-armored.png' })
export class CharacterSkinArmoredAtlas {}

// ============================================
// Example Render Layers
// ============================================

@RenderLayer({ order: 150 })
export class WaterReflectionLayer {}

@RenderLayer({ order: 250 })
export class ParticleLayer {}

// ============================================
// Example Sprite Layer Components
// ============================================

/**
 * Body layer for character rendering.
 */
export class BodyLayer extends SpriteLayerComponent {
  static Builder = class BodyLayerBuilder extends SpriteLayerBuilder<BodyLayer> {
    static override create(): BodyLayerBuilder {
      return new BodyLayerBuilder();
    }

    static fromData(data: {
      atlas: SpriteAtlasClass;
      state: SpriteStateRef;
      frameIndex?: number;
      direction?: SpriteDirection;
    }): BodyLayerBuilder {
      return BodyLayerBuilder.create()
        .withAtlas(data.atlas)
        .withState(data.state)
        .withFrame(data.frameIndex ?? 0)
        .withDirection(data.direction ?? SpriteDirection.SOUTH);
    }

    build(): BodyLayer {
      return new BodyLayer(...this._buildArgs());
    }
  };
}

/**
 * Hair layer for character rendering.
 */
export class HairLayer extends SpriteLayerComponent {
  static Builder = class HairLayerBuilder extends SpriteLayerBuilder<HairLayer> {
    static override create(): HairLayerBuilder {
      return new HairLayerBuilder();
    }

    static fromData(data: {
      atlas: SpriteAtlasClass;
      state: SpriteStateRef;
      frameIndex?: number;
      direction?: SpriteDirection;
    }): HairLayerBuilder {
      return HairLayerBuilder.create()
        .withAtlas(data.atlas)
        .withState(data.state)
        .withFrame(data.frameIndex ?? 0)
        .withDirection(data.direction ?? SpriteDirection.SOUTH);
    }

    build(): HairLayer {
      return new HairLayer(...this._buildArgs());
    }
  };
}

/**
 * Weapon layer with multiply blend mode default.
 */
export class WeaponLayer extends SpriteLayerComponent {
  static Builder = class WeaponLayerBuilder extends SpriteLayerBuilder<WeaponLayer> {
    constructor() {
      super();
      // Weapons default to normal blend
      this._blendMode = BlendMode.NORMAL;
    }

    static override create(): WeaponLayerBuilder {
      return new WeaponLayerBuilder();
    }

    static fromData(data: {
      atlas: SpriteAtlasClass;
      state: SpriteStateRef;
      frameIndex?: number;
      direction?: SpriteDirection;
    }): WeaponLayerBuilder {
      return WeaponLayerBuilder.create()
        .withAtlas(data.atlas)
        .withState(data.state)
        .withFrame(data.frameIndex ?? 0)
        .withDirection(data.direction ?? SpriteDirection.SOUTH);
    }

    build(): WeaponLayer {
      return new WeaponLayer(...this._buildArgs());
    }
  };
}

/**
 * Blood decal layer with multiply blend mode.
 */
export class BloodDecalLayer extends SpriteLayerComponent {
  static Builder = class BloodDecalLayerBuilder extends SpriteLayerBuilder<BloodDecalLayer> {
    constructor() {
      super();
      this._blendMode = BlendMode.MULTIPLY;
    }

    static override create(): BloodDecalLayerBuilder {
      return new BloodDecalLayerBuilder();
    }

    build(): BloodDecalLayer {
      return new BloodDecalLayer(...this._buildArgs());
    }
  };
}

// ============================================
// Example Animation Clip
// ============================================

export function createWalkAnimationClip(): AnimationClip {
  // Body frames sampler
  const bodySampler = AnimationSampler.Builder.create()
    .withId('body-frames')
    .withInterpolation(InterpolationMode.STEP)
    .withSequentialFrames(4)
    .build();

  // Hair bounce sampler
  const hairBounceSampler = AnimationSampler.Builder.create()
    .withId('hair-bounce')
    .withInterpolation(InterpolationMode.LINEAR)
    .withKeyframes([0, 1, 2, 3, 4], [0, -1, 0, -1, 0])
    .build();

  // Channels
  const bodyChannel = AnimationChannel.Builder.create()
    .withSampler('body-frames')
    .withTarget(BodyLayer, AnimatableProperty.FRAME_INDEX)
    .build();

  const hairChannel = AnimationChannel.Builder.create()
    .withSampler('hair-bounce')
    .withTarget(HairLayer, AnimatableProperty.OFFSET_Y)
    .build();

  // Tags
  const feetPlantedTag = FrameTag.Builder.create().withName('feet-planted').withFrames(0, 2).build();

  const canInterruptTag = FrameTag.Builder.create().withName('can-interrupt').withFrames(0, 1, 2, 3).build();

  // Build the clip
  return AnimationClip.Builder.create()
    .withId('character-walk')
    .withName('Walk Cycle')
    .withFrameCount(4)
    .withFrameRate(12)
    .withLoopMode('loop')
    .withLoopPoint(0)
    .withSampler(bodySampler)
    .withSampler(hairBounceSampler)
    .withChannel(bodyChannel)
    .withChannel(hairChannel)
    .withTag(feetPlantedTag)
    .withTag(canInterruptTag)
    .build();
}

// ============================================
// Example Attachment Slots
// ============================================

export const CharacterSlots = {
  Body: { name: 'Body', defaultOffset: { x: 0, y: 0 }, zOrder: 0 },
  Hair: { name: 'Hair', defaultOffset: { x: 0, y: -4 }, zOrder: 10 },
  RightHand: { name: 'RightHand', defaultOffset: { x: 8, y: 0 }, zOrder: 20 },
} as const;

// ============================================
// Helper Functions for Tests
// ============================================

/**
 * Create a complete character composite structure.
 */
export function createCharacterComposite(): CompositeStructureComponent {
  const bodyLayer = BodyLayer.Builder.create()
    .withAtlas(CharacterBodyAtlas)
    .withState(CharacterBodyAtlas.idle)
    .build();
  const hairLayer = HairLayer.Builder.create()
    .withAtlas(HairStylesAtlas)
    .withState(HairStylesAtlas.style01)
    .build();
  const weaponLayer = WeaponLayer.Builder.create()
    .withAtlas(WeaponAtlas)
    .withState(WeaponAtlas.sword)
    .build();

  return CompositeStructureComponent.Builder.create()
    .withAttachment(CharacterSlots.Body, bodyLayer)
    .withAttachment(CharacterSlots.Hair, hairLayer)
    .withAttachment(CharacterSlots.RightHand, weaponLayer)
    .build();
}

/**
 * Create a character with UV mapping (Astortion-style).
 */
export function createAppearanceLookup(): AppearanceLookupComponent {
  return AppearanceLookupComponent.Builder.create()
    .withLookupAtlas(CharacterSkinDefaultAtlas)
    .withVariant('armored', CharacterSkinArmoredAtlas)
    .withActiveVariant(undefined)
    .build();
}

/**
 * Create a render layer component.
 */
export function createRenderLayerComponent(
  layer: RenderLayerClass = EntityLayer,
  zIndex: number = 0,
): RenderLayerComponent {
  return RenderLayerComponent.Builder.create().withLayer(layer).withZIndex(zIndex).build();
}

/**
 * Create a render transform with position.
 */
export function createTransform(x: number, y: number): RenderTransformComponent {
  return RenderTransformComponent.Builder.create().withTranslate(x, y).build();
}

/**
 * Create an animation state.
 */
export function createAnimationState(clipId: string, frame: number = 0): AnimationStateComponent {
  return AnimationStateComponent.Builder.create()
    .withClipId(clipId)
    .withCurrentFrame(frame)
    .withIsPlaying(true)
    .build();
}

