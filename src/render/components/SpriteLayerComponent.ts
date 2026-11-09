/**
 * Abstract base class for sprite layer components.
 * Concrete layer classes (BodyLayer, HairLayer, etc.) extend this.
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { NetworkField, Mutator } from '../../serialization/registry';
import { MutatorResult } from '../../serialization/types';
import { SpriteAtlasClass, SpriteStateRef, SpriteAtlasSerializer, SpriteStateSerializer } from '../atlas';
import { BlendMode, ColorRGBA, SpriteDirection, PixelRegion, Transform2D } from '../types';

/**
 * Abstract base class for sprite layer components.
 *
 * Each visual layer role should define its own class extending this,
 * which enforces uniqueness (one BodyLayer per entity) and enables
 * type-safe references in animations and composites.
 *
 * @example
 * ```typescript
 * class BodyLayer extends SpriteLayerComponent {
 *   static Builder = class extends SpriteLayerBuilder<BodyLayer> {
 *     build() { return new BodyLayer(...this._buildArgs()); }
 *   };
 * }
 * ```
 */
export abstract class SpriteLayerComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  /** Class reference to the sprite atlas */
  @NetworkField({ serializer: SpriteAtlasSerializer })
  public atlas: SpriteAtlasClass;

  /** State within the atlas */
  @NetworkField({ serializer: SpriteStateSerializer })
  public state: SpriteStateRef;

  /** Current frame index within the state */
  @NetworkField()
  public frameIndex: number;

  /** Direction for directional sprites */
  @NetworkField()
  public direction: SpriteDirection;

  /** Local transform relative to parent */
  @NetworkField()
  public localTransform: Transform2D;

  /** Blend mode for compositing */
  @NetworkField()
  public blendMode: BlendMode;

  /** Optional tint color */
  @NetworkField()
  public tint: ColorRGBA | undefined;

  /** Opacity (0-1) */
  @NetworkField()
  public opacity: number;

  /** Whether this layer is enabled for rendering */
  @NetworkField()
  public enabled: boolean;

  /** Z-order for layer stacking within the entity (higher = in front) */
  @NetworkField()
  public zOrder: number;

  // ============================================
  // Mutators - serializable operations for updating properties
  // ============================================

  /** Set the sprite state (e.g., for switching animations) */
  @Mutator()
  static setState(draft: SpriteLayerComponent, state: SpriteStateRef): MutatorResult {
    draft.state = state;
    return { success: true };
  }

  /** Set the current frame index */
  @Mutator()
  static setFrameIndex(draft: SpriteLayerComponent, frameIndex: number): MutatorResult {
    if (typeof frameIndex !== 'number' || frameIndex < 0) {
      return { success: false, reason: `Invalid frame index: ${frameIndex}` };
    }
    draft.frameIndex = frameIndex;
    return { success: true };
  }

  /** Set the direction for directional sprites */
  @Mutator()
  static setDirection(draft: SpriteLayerComponent, direction: SpriteDirection): MutatorResult {
    draft.direction = direction;
    return { success: true };
  }

  /** Set the opacity (0-1) */
  @Mutator()
  static setOpacity(draft: SpriteLayerComponent, opacity: number): MutatorResult {
    if (typeof opacity !== 'number' || opacity < 0 || opacity > 1) {
      return { success: false, reason: `Invalid opacity: ${opacity}, must be 0-1` };
    }
    draft.opacity = opacity;
    return { success: true };
  }

  /** Enable or disable the layer */
  @Mutator()
  static setEnabled(draft: SpriteLayerComponent, enabled: boolean): MutatorResult {
    draft.enabled = enabled;
    return { success: true };
  }

  /** Set the tint color */
  @Mutator()
  static setTint(draft: SpriteLayerComponent, tint: ColorRGBA | undefined): MutatorResult {
    draft.tint = tint;
    return { success: true };
  }

  /** Set the z-order for layer stacking */
  @Mutator()
  static setZOrder(draft: SpriteLayerComponent, zOrder: number): MutatorResult {
    draft.zOrder = zOrder;
    return { success: true };
  }

  /** Set the local translation offset (e.g., for item dispersal) */
  @Mutator()
  static setLocalTranslation(draft: SpriteLayerComponent, translateX: number, translateY: number): MutatorResult {
    draft.localTransform = {
      ...draft.localTransform,
      translateX,
      translateY,
    };
    return { success: true };
  }

  constructor(
    atlas: SpriteAtlasClass,
    state: SpriteStateRef,
    frameIndex: number,
    direction: SpriteDirection,
    localTransform: Transform2D,
    blendMode: BlendMode,
    tint: ColorRGBA | undefined,
    opacity: number,
    enabled: boolean = true,
    zOrder: number = 0,
  ) {
    super();
    this.atlas = atlas;
    this.state = state;
    this.frameIndex = frameIndex;
    this.direction = direction;
    this.localTransform = localTransform;
    this.blendMode = blendMode;
    this.tint = tint;
    this.opacity = opacity;
    this.enabled = enabled;
    this.zOrder = zOrder;
  }

  /**
   * Resolve the current frame to a pixel region, accounting for direction.
   *
   * For directional sprites, the frame index is offset based on the direction.
   * The standard layout assumes frames are arranged as:
   * [dir0_frame0, dir0_frame1, ..., dir1_frame0, dir1_frame1, ...]
   *
   * If the state has fewer frames than expected for all directions,
   * this falls back to wrapping within the available frames.
   */
  getFrameRegion(): PixelRegion {
    const frameCount = this.state.frames.length;
    const framesPerDirection = Math.floor(frameCount / this.state.directions);

    if (framesPerDirection === 0 || this.state.directions === 1) {
      // Single direction or not enough frames - just use frame index directly
      const frameIdx = this.frameIndex % frameCount;
      return this.state.frames[frameIdx].region;
    }

    // Calculate the offset for the current direction
    const directionOffset = this.direction * framesPerDirection;
    const frameInDirection = this.frameIndex % framesPerDirection;
    const absoluteFrameIdx = (directionOffset + frameInDirection) % frameCount;

    return this.state.frames[absoluteFrameIdx].region;
  }

  /**
   * Get the number of frames per direction for this layer's state.
   */
  getFramesPerDirection(): number {
    if (this.state.directions <= 1) {
      return this.state.frames.length;
    }
    return Math.floor(this.state.frames.length / this.state.directions);
  }
}

/**
 * Type for sprite layer class references.
 * Used in CompositeStructureComponent and AnimationChannel.
 */
export type SpriteLayerClass = typeof SpriteLayerComponent & {
  new (...args: ConstructorParameters<typeof SpriteLayerComponent>): SpriteLayerComponent;
};

