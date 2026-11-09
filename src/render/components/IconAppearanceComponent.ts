/**
 * Component for specifying a custom UI icon appearance.
 * 
 * When present, UIIconRenderer uses this instead of deriving from SpriteLayerComponent.
 * This allows items to have a different icon than their world sprite.
 * 
 * Simplified compared to SpriteLayerComponent - no direction, transform, or blend mode.
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { NetworkField, Networked } from '../../serialization/registry';
import { SpriteAtlasClass, SpriteStateRef, SpriteAtlasSerializer, SpriteStateSerializer } from '../atlas';
import { ColorRGBA, PixelRegion } from '../types';

/**
 * Component that provides a custom icon appearance for UI rendering.
 * 
 * If an entity has this component, UIIconRenderer will use it instead of
 * deriving the icon from SpriteLayerComponent data.
 * 
 * @example
 * ```typescript
 * const iconComp = IconAppearanceComponent.Builder.create()
 *   .withAtlas(ItemIconsAtlas)
 *   .withState(ItemIconsAtlas.states.sword)
 *   .withFrameIndex(0)
 *   .build();
 * ```
 */
@Networked()
export class IconAppearanceComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  /** Class reference to the sprite atlas containing the icon */
  @NetworkField({ serializer: SpriteAtlasSerializer })
  public atlas: SpriteAtlasClass;

  /** State within the atlas */
  @NetworkField({ serializer: SpriteStateSerializer })
  public state: SpriteStateRef;

  /** Frame index within the state (for animated icons or variants) */
  @NetworkField()
  public frameIndex: number;

  /** Optional tint color for the icon */
  @NetworkField()
  public tint: ColorRGBA | undefined;

  constructor(
    atlas: SpriteAtlasClass,
    state: SpriteStateRef,
    frameIndex: number = 0,
    tint?: ColorRGBA,
  ) {
    super();
    this.atlas = atlas;
    this.state = state;
    this.frameIndex = frameIndex;
    this.tint = tint;
  }

  /**
   * Get the pixel region for the current frame.
   * Always uses direction 0 (south-facing) for icons.
   */
  getFrameRegion(): PixelRegion {
    const frameCount = this.state.frames.length;
    const framesPerDirection = Math.floor(frameCount / this.state.directions);

    if (framesPerDirection === 0 || this.state.directions === 1) {
      // Single direction - use frame index directly
      const frameIdx = this.frameIndex % frameCount;
      return this.state.frames[frameIdx].region;
    }

    // Use direction 0 (south) for icons
    const frameInDirection = this.frameIndex % framesPerDirection;
    return this.state.frames[frameInDirection].region;
  }

  /**
   * Generate a cache key for this icon appearance.
   * Used by UIIconRenderer for caching rendered icons.
   */
  getCacheKey(): string {
    const tintKey = this.tint
      ? `:${this.tint.r.toFixed(2)}-${this.tint.g.toFixed(2)}-${this.tint.b.toFixed(2)}-${this.tint.a.toFixed(2)}`
      : '';
    return `${this.atlas.name}:${this.state.stateName}:${this.frameIndex}${tintKey}`;
  }

  static Builder = class {
    _atlas: SpriteAtlasClass | null = null;
    _state: SpriteStateRef | null = null;
    _frameIndex = 0;
    _tint?: ColorRGBA;

    static create(): InstanceType<typeof IconAppearanceComponent.Builder> {
      return new this();
    }

    static fromData(data: {
      atlas: SpriteAtlasClass;
      state: SpriteStateRef;
      frameIndex?: number;
      tint?: ColorRGBA;
    }): InstanceType<typeof IconAppearanceComponent.Builder> {
      const builder = this.create()
        .withAtlas(data.atlas)
        .withState(data.state)
        .withFrameIndex(data.frameIndex ?? 0);
      if (data.tint !== undefined) {
        builder.withTint(data.tint);
      }
      return builder;
    }

    withAtlas(atlas: SpriteAtlasClass): this {
      this._atlas = atlas;
      return this;
    }

    withState(state: SpriteStateRef): this {
      this._state = state;
      return this;
    }

    withFrameIndex(frameIndex: number): this {
      this._frameIndex = frameIndex;
      return this;
    }

    withTint(tint?: ColorRGBA): this {
      this._tint = tint;
      return this;
    }

    build(): IconAppearanceComponent {
      if (!this._atlas) throw new Error('IconAppearanceComponent requires atlas');
      if (!this._state) throw new Error('IconAppearanceComponent requires state');
      return new IconAppearanceComponent(this._atlas, this._state, this._frameIndex, this._tint);
    }
  };
}

