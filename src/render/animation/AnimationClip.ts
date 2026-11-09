/**
 * Animation clip - the complete animation asset.
 */

import { AnimationChannel } from './AnimationChannel';
import { AnimationSampler } from './AnimationSampler';
import { FrameTag } from './FrameTag';
import { LoopMode } from './types';

/**
 * An animation clip is a complete animation asset.
 *
 * It contains samplers (how values change), channels (what to animate),
 * and tags (metadata for controlled transitions).
 *
 * @example
 * ```typescript
 * const walkClip = AnimationClip.Builder.create()
 *   .withId('character-walk')
 *   .withName('Walk Cycle')
 *   .withFrameCount(8)
 *   .withFrameRate(12)
 *   .withLoopMode('loop')
 *   .withSampler(bodySampler)
 *   .withSampler(bounceSampler)
 *   .withChannel(bodyChannel)
 *   .withChannel(hairChannel)
 *   .withTag(feetPlantedTag)
 *   .build();
 * ```
 */
export class AnimationClip {
  constructor(
    /** Unique identifier for this clip */
    public readonly id: string,
    /** Human-readable name */
    public readonly name: string,
    /** Total number of frames in this clip */
    public readonly frameCount: number,
    /** Frames per second for playback */
    public readonly frameRate: number,
    /** How the animation loops */
    public readonly loopMode: LoopMode,
    /** Frame to loop back to (for 'loop' mode) */
    public readonly loopPoint: number,
    /** Samplers defining how values change */
    public readonly samplers: readonly AnimationSampler[],
    /** Channels connecting samplers to targets */
    public readonly channels: readonly AnimationChannel[],
    /** Tags marking specific frames */
    public readonly tags: readonly FrameTag[],
  ) {}

  /**
   * Get a sampler by ID.
   */
  getSampler(id: string): AnimationSampler | undefined {
    return this.samplers.find((s) => s.id === id);
  }

  /**
   * Get a tag by name.
   */
  getTag(name: string): FrameTag | undefined {
    return this.tags.find((t) => t.name === name);
  }

  /**
   * Check if the current frame has a specific tag.
   */
  hasTagAtFrame(tagName: string, frame: number): boolean {
    const tag = this.getTag(tagName);
    return tag ? tag.hasFrame(frame) : false;
  }

  /**
   * Get the duration of this clip in seconds.
   */
  getDuration(): number {
    return this.frameCount / this.frameRate;
  }

  static Builder = class {
    _id: string = '';
    _name: string = '';
    _frameCount: number = 0;
    _frameRate: number = 12;
    _loopMode: LoopMode = 'loop';
    _loopPoint: number = 0;
    _samplers: AnimationSampler[] = [];
    _channels: AnimationChannel[] = [];
    _tags: FrameTag[] = [];

    static create(): InstanceType<typeof AnimationClip.Builder> {
      return new this();
    }

    static fromData(data: {
      id: string;
      name: string;
      frameCount: number;
      frameRate?: number;
      loopMode?: LoopMode;
      loopPoint?: number;
      samplers?: AnimationSampler[];
      channels?: AnimationChannel[];
      tags?: FrameTag[];
    }): InstanceType<typeof AnimationClip.Builder> {
      const builder = this.create()
        .withId(data.id)
        .withName(data.name)
        .withFrameCount(data.frameCount)
        .withFrameRate(data.frameRate ?? 12)
        .withLoopMode(data.loopMode ?? 'loop')
        .withLoopPoint(data.loopPoint ?? 0);

      data.samplers?.forEach((s) => builder.withSampler(s));
      data.channels?.forEach((c) => builder.withChannel(c));
      data.tags?.forEach((t) => builder.withTag(t));

      return builder;
    }

    withId(id: string): this {
      this._id = id;
      return this;
    }

    withName(name: string): this {
      this._name = name;
      return this;
    }

    withFrameCount(count: number): this {
      this._frameCount = count;
      return this;
    }

    withFrameRate(fps: number): this {
      this._frameRate = fps;
      return this;
    }

    withLoopMode(mode: LoopMode): this {
      this._loopMode = mode;
      return this;
    }

    withLoopPoint(frame: number): this {
      this._loopPoint = frame;
      return this;
    }

    withSampler(sampler: AnimationSampler): this {
      this._samplers.push(sampler);
      return this;
    }

    withChannel(channel: AnimationChannel): this {
      this._channels.push(channel);
      return this;
    }

    withTag(tag: FrameTag): this {
      this._tags.push(tag);
      return this;
    }

    build(): AnimationClip {
      return new AnimationClip(
        this._id,
        this._name,
        this._frameCount,
        this._frameRate,
        this._loopMode,
        this._loopPoint,
        Object.freeze([...this._samplers]),
        Object.freeze([...this._channels]),
        Object.freeze([...this._tags]),
      );
    }
  };
}

