/**
 * Component for runtime animation playback state.
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';

/**
 * Pending transition to another animation clip.
 */
export type PendingTransition = {
  /** Clip ID to transition to */
  toClipId: string;

  /** Optional tag to wait for before transitioning */
  waitForTag?: string;

  /** Maximum frames to wait for the tag (fallback if tag not hit) */
  maxWaitFrames?: number;

  /** Number of frames to blend between clips */
  blendFrames?: number;
};

/**
 * Component that stores the runtime animation playback state.
 *
 * The animation system reads this to determine what clip is playing
 * and at what frame, then updates layer properties accordingly.
 *
 * @example
 * ```typescript
 * const animState = AnimationStateComponent.Builder.create()
 *   .withClipId('character-walk')
 *   .withPlaybackSpeed(1.0)
 *   .withIsPlaying(true)
 *   .build();
 *
 * // Later, queue a transition to idle when feet are planted
 * const withTransition = AnimationStateComponent.Builder.create()
 *   .withClipId('character-walk')
 *   .withCurrentFrame(currentFrame)
 *   .withPendingTransition({
 *     toClipId: 'character-idle',
 *     waitForTag: 'feet-planted',
 *     maxWaitFrames: 4,
 *   })
 *   .build();
 * ```
 */
export class AnimationStateComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  constructor(
    /** ID of the currently playing clip */
    public readonly clipId: string,
    /** Current frame (can be fractional) */
    public readonly currentFrame: number,
    /** Playback speed multiplier (1.0 = normal) */
    public readonly playbackSpeed: number,
    /** Whether the animation is playing */
    public readonly isPlaying: boolean,
    /** Pending transition to another clip */
    public readonly pendingTransition?: PendingTransition,
  ) {
    super();
  }

  static Builder = class {
    _clipId: string = '';
    _currentFrame: number = 0;
    _playbackSpeed: number = 1.0;
    _isPlaying: boolean = true;
    _pendingTransition?: PendingTransition;

    static create(): InstanceType<typeof AnimationStateComponent.Builder> {
      return new this();
    }

    static fromData(data: {
      clipId: string;
      currentFrame?: number;
      playbackSpeed?: number;
      isPlaying?: boolean;
      pendingTransition?: PendingTransition;
    }): InstanceType<typeof AnimationStateComponent.Builder> {
      return this.create()
        .withClipId(data.clipId)
        .withCurrentFrame(data.currentFrame ?? 0)
        .withPlaybackSpeed(data.playbackSpeed ?? 1.0)
        .withIsPlaying(data.isPlaying ?? true)
        .withPendingTransition(data.pendingTransition);
    }

    withClipId(clipId: string): this {
      this._clipId = clipId;
      return this;
    }

    withCurrentFrame(frame: number): this {
      this._currentFrame = frame;
      return this;
    }

    withPlaybackSpeed(speed: number): this {
      this._playbackSpeed = speed;
      return this;
    }

    withIsPlaying(playing: boolean): this {
      this._isPlaying = playing;
      return this;
    }

    withPendingTransition(transition?: PendingTransition): this {
      this._pendingTransition = transition;
      return this;
    }

    build(): AnimationStateComponent {
      return new AnimationStateComponent(
        this._clipId,
        this._currentFrame,
        this._playbackSpeed,
        this._isPlaying,
        this._pendingTransition,
      );
    }
  };
}

