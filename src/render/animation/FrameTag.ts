/**
 * Frame tag - marks specific frames with metadata for controlled transitions.
 */

/**
 * A frame tag marks specific frames within an animation clip.
 *
 * Tags are used for controlled animation transitions. For example,
 * a 'feet-planted' tag on frames where the character's feet touch
 * the ground allows smooth transitions to idle without sliding.
 *
 * @example
 * ```typescript
 * const feetPlanted = FrameTag.Builder.create()
 *   .withName('feet-planted')
 *   .withFrames(0, 4)
 *   .build();
 *
 * const canInterrupt = FrameTag.Builder.create()
 *   .withName('can-interrupt')
 *   .withFrames(0, 1, 4, 5)
 *   .build();
 * ```
 */
export class FrameTag {
  constructor(
    /** Tag name */
    public readonly name: string,
    /** Frame indices that have this tag */
    public readonly frames: readonly number[],
  ) {}

  /**
   * Check if a frame has this tag.
   */
  hasFrame(frame: number): boolean {
    return this.frames.includes(Math.floor(frame));
  }

  static Builder = class {
    _name: string = '';
    _frames: number[] = [];

    static create(): InstanceType<typeof FrameTag.Builder> {
      return new this();
    }

    static fromData(data: { name: string; frames: number[] }): InstanceType<typeof FrameTag.Builder> {
      return this.create().withName(data.name).withFrames(...data.frames);
    }

    withName(name: string): this {
      this._name = name;
      return this;
    }

    withFrames(...frames: number[]): this {
      this._frames = frames;
      return this;
    }

    build(): FrameTag {
      return new FrameTag(this._name, Object.freeze([...this._frames]));
    }
  };
}

