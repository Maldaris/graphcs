/**
 * Animation sampler - defines how values change over time.
 */

import { InterpolationMode } from './types';

/**
 * An animation sampler defines HOW values change over time.
 *
 * Input values are typically frame indices (0, 1, 2, ...).
 * Output values are the animated property values at each input.
 *
 * @example
 * ```typescript
 * // Sequential frames for sprite animation
 * const bodySampler = AnimationSampler.Builder.create()
 *   .withId('body-frames')
 *   .withInterpolation(InterpolationMode.STEP)
 *   .withSequentialFrames(8)
 *   .build();
 *
 * // Oscillating offset for bounce effect
 * const bounceSampler = AnimationSampler.Builder.create()
 *   .withId('bounce')
 *   .withInterpolation(InterpolationMode.LINEAR)
 *   .withKeyframes([0, 2, 4, 6, 8], [0, -2, 0, -2, 0])
 *   .build();
 * ```
 */
export class AnimationSampler {
  constructor(
    /** Unique identifier for this sampler within a clip */
    public readonly id: string,
    /** Interpolation mode */
    public readonly interpolation: InterpolationMode,
    /** Input values (typically frame indices) */
    public readonly input: readonly number[],
    /** Output values at each input */
    public readonly output: readonly number[],
  ) {}

  /**
   * Sample the value at a given time.
   */
  sample(time: number): number {
    if (this.input.length === 0) return 0;
    if (this.input.length === 1) return this.output[0];

    // Find the bracketing keyframes
    let i = 0;
    while (i < this.input.length - 1 && this.input[i + 1] <= time) {
      i++;
    }

    if (i >= this.input.length - 1) {
      return this.output[this.output.length - 1];
    }

    if (this.interpolation === InterpolationMode.STEP) {
      return this.output[i];
    }

    // Linear interpolation
    const t0 = this.input[i];
    const t1 = this.input[i + 1];
    const v0 = this.output[i];
    const v1 = this.output[i + 1];

    if (t1 === t0) return v0;

    const alpha = (time - t0) / (t1 - t0);
    return v0 + (v1 - v0) * alpha;
  }

  static Builder = class {
    _id: string = '';
    _interpolation: InterpolationMode = InterpolationMode.STEP;
    _input: number[] = [];
    _output: number[] = [];

    static create(): InstanceType<typeof AnimationSampler.Builder> {
      return new this();
    }

    static fromData(data: {
      id: string;
      interpolation?: InterpolationMode;
      input: number[];
      output: number[];
    }): InstanceType<typeof AnimationSampler.Builder> {
      return this.create()
        .withId(data.id)
        .withInterpolation(data.interpolation ?? InterpolationMode.STEP)
        .withKeyframes(data.input, data.output);
    }

    withId(id: string): this {
      this._id = id;
      return this;
    }

    withInterpolation(mode: InterpolationMode): this {
      this._interpolation = mode;
      return this;
    }

    withKeyframes(input: number[], output: number[]): this {
      this._input = input;
      this._output = output;
      return this;
    }

    /**
     * Convenience method for sequential frame indices.
     * Generates input [0, 1, 2, ...] and output [startFrame, startFrame+1, ...].
     */
    withSequentialFrames(count: number, startFrame: number = 0): this {
      this._input = Array.from({ length: count }, (_, i) => i);
      this._output = Array.from({ length: count }, (_, i) => startFrame + i);
      return this;
    }

    build(): AnimationSampler {
      return new AnimationSampler(this._id, this._interpolation, Object.freeze([...this._input]), Object.freeze([...this._output]));
    }
  };
}

