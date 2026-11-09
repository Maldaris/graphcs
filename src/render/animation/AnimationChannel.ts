/**
 * Animation channel - connects a sampler to a target layer property.
 */

import { SpriteLayerClass } from '../components/SpriteLayerComponent';
import { AnimatableProperty } from './types';

/**
 * An animation channel connects a sampler to a specific target.
 *
 * The target is a layer CLASS reference (not a string) and a property.
 * This provides type safety and allows the animation system to find
 * the correct child entity with that layer component.
 *
 * @example
 * ```typescript
 * const bodyFrameChannel = AnimationChannel.Builder.create()
 *   .withSampler('body-frames')
 *   .withTarget(BodyLayer, AnimatableProperty.FRAME_INDEX)
 *   .build();
 *
 * const hairBounceChannel = AnimationChannel.Builder.create()
 *   .withSampler('bounce')
 *   .withTarget(HairLayer, AnimatableProperty.OFFSET_Y)
 *   .build();
 * ```
 */
export class AnimationChannel {
  constructor(
    /** ID of the sampler this channel reads from */
    public readonly samplerId: string,
    /** Class reference to the target layer */
    public readonly targetLayerClass: SpriteLayerClass,
    /** Property to animate on the target layer */
    public readonly property: AnimatableProperty,
  ) {}

  static Builder = class {
    _samplerId: string = '';
    _targetLayerClass: SpriteLayerClass = null!;
    _property: AnimatableProperty = AnimatableProperty.FRAME_INDEX;

    static create(): InstanceType<typeof AnimationChannel.Builder> {
      return new this();
    }

    static fromData(data: {
      samplerId: string;
      targetLayerClass: SpriteLayerClass;
      property: AnimatableProperty;
    }): InstanceType<typeof AnimationChannel.Builder> {
      return this.create().withSampler(data.samplerId).withTarget(data.targetLayerClass, data.property);
    }

    withSampler(samplerId: string): this {
      this._samplerId = samplerId;
      return this;
    }

    /**
     * Set the target layer and property using type-safe class reference.
     */
    withTarget(layerClass: SpriteLayerClass, property: AnimatableProperty): this {
      this._targetLayerClass = layerClass;
      this._property = property;
      return this;
    }

    build(): AnimationChannel {
      return new AnimationChannel(this._samplerId, this._targetLayerClass, this._property);
    }
  };
}

