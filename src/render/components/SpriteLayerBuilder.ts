/**
 * Shared builder base for sprite layer component classes.
 */

import { SpriteAtlasClass, SpriteStateRef } from '../atlas';
import { BlendMode, ColorRGBA, DEFAULT_TRANSFORM_2D, SpriteDirection, Transform2D } from '../types';
import { SpriteLayerComponent } from './SpriteLayerComponent';

/**
 * Abstract builder base class for sprite layer components.
 *
 * Concrete layer classes extend this to inherit all the with* methods,
 * only needing to implement build() and create() to construct their specific type.
 *
 * Note: Subclasses MUST override the static `create()` method to return their
 * specific builder type. The base implementation is provided as a fallback.
 *
 * @example
 * ```typescript
 * class BodyLayer extends SpriteLayerComponent {
 *   static Builder = class BodyLayerBuilder extends SpriteLayerBuilder<BodyLayer> {
 *     static override create(): BodyLayerBuilder {
 *       return new BodyLayerBuilder();
 *     }
 *     build() { return new BodyLayer(...this._buildArgs()); }
 *   };
 * }
 *
 * // Usage:
 * const body = BodyLayer.Builder.create()
 *   .withAtlas(CharacterBodyAtlas)
 *   .withState(CharacterBodyAtlas.idle)
 *   .withDirection(Direction.SOUTH)
 *   .build();
 * ```
 */
export abstract class SpriteLayerBuilder<T extends SpriteLayerComponent> {
  _atlas: SpriteAtlasClass = null!;
  _state: SpriteStateRef = null!;
  _frameIndex: number = 0;
  _direction: SpriteDirection = SpriteDirection.SOUTH;
  _localTransform: Transform2D = { ...DEFAULT_TRANSFORM_2D };
  _blendMode: BlendMode = BlendMode.NORMAL;
  _tint?: ColorRGBA;
  _opacity: number = 1.0;
  _enabled: boolean = true;
  _zOrder: number = 0;

  /**
   * Create a new builder instance.
   * Subclasses should override this to return their specific type.
   *
   * @example
   * ```typescript
   * static override create(): MyLayerBuilder {
   *   return new MyLayerBuilder();
   * }
   * ```
   */
  static create(): SpriteLayerBuilder<SpriteLayerComponent> {
    throw new Error('SpriteLayerBuilder.create() must be overridden by subclasses');
  }

  /**
   * Create from deserialized data.
   * Subclasses should override this to use their own create() method.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  static fromData(_data: {
    atlas: SpriteAtlasClass;
    state: SpriteStateRef;
    frameIndex?: number;
    direction?: SpriteDirection;
    localTransform?: Transform2D;
    blendMode?: BlendMode;
    tint?: ColorRGBA;
    opacity?: number;
    enabled?: boolean;
    zOrder?: number;
  }): SpriteLayerBuilder<SpriteLayerComponent> {
    throw new Error('SpriteLayerBuilder.fromData() must be overridden by subclasses');
  }

  /**
   * Helper to apply common fromData fields to a builder.
   * Subclasses can call this in their fromData implementation.
   *
   * Note: This is public (should be called with underscore prefix) because
   * TypeScript doesn't allow protected members on anonymous classes.
   */
  applyFromData(data: {
    atlas: SpriteAtlasClass;
    state: SpriteStateRef;
    frameIndex?: number;
    direction?: SpriteDirection;
    localTransform?: Transform2D;
    blendMode?: BlendMode;
    tint?: ColorRGBA;
    opacity?: number;
    enabled?: boolean;
    zOrder?: number;
  }): this {
    this._atlas = data.atlas;
    this._state = data.state;
    if (data.frameIndex !== undefined) this._frameIndex = data.frameIndex;
    if (data.direction !== undefined) this._direction = data.direction;
    if (data.localTransform !== undefined) this._localTransform = data.localTransform;
    if (data.blendMode !== undefined) this._blendMode = data.blendMode;
    if (data.tint !== undefined) this._tint = data.tint;
    if (data.opacity !== undefined) this._opacity = data.opacity;
    if (data.enabled !== undefined) this._enabled = data.enabled;
    if (data.zOrder !== undefined) this._zOrder = data.zOrder;
    return this;
  }

  withAtlas(atlas: SpriteAtlasClass): this {
    this._atlas = atlas;
    return this;
  }

  withState(state: SpriteStateRef): this {
    this._state = state;
    return this;
  }

  withFrame(index: number): this {
    this._frameIndex = index;
    return this;
  }

  withDirection(dir: SpriteDirection): this {
    this._direction = dir;
    return this;
  }

  withLocalTransform(transform: Partial<Transform2D>): this {
    this._localTransform = { ...DEFAULT_TRANSFORM_2D, ...transform };
    return this;
  }

  withBlendMode(mode: BlendMode): this {
    this._blendMode = mode;
    return this;
  }

  withTint(tint?: ColorRGBA): this {
    this._tint = tint;
    return this;
  }

  withOpacity(opacity: number): this {
    this._opacity = opacity;
    return this;
  }

  withEnabled(enabled: boolean): this {
    this._enabled = enabled;
    return this;
  }

  withZOrder(zOrder: number): this {
    this._zOrder = zOrder;
    return this;
  }

  /**
   * Get constructor arguments for SpriteLayerComponent.
   * Used by concrete builders in their build() method.
   *
   * Note: This is public (with underscore prefix) because TypeScript doesn't
   * allow protected members on anonymous classes of exported types.
   */
  _buildArgs(): ConstructorParameters<typeof SpriteLayerComponent> {
    return [
      this._atlas,
      this._state,
      this._frameIndex,
      this._direction,
      this._localTransform,
      this._blendMode,
      this._tint,
      this._opacity,
      this._enabled,
      this._zOrder,
    ];
  }

  /**
   * Build the component instance.
   * Must be implemented by concrete builder classes.
   */
  abstract build(): T;
}

