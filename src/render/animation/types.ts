/**
 * Core types for the animation system.
 */

/**
 * Interpolation modes for animation samplers.
 */
export enum InterpolationMode {
  /**
   * Discrete frame changes - value jumps at keyframes.
   * Most common for pixel art sprite animations.
   */
  STEP = 'step',

  /**
   * Linear interpolation between keyframes.
   * Good for smooth transform animations.
   */
  LINEAR = 'linear',
}

/**
 * Properties that can be animated on a sprite layer.
 */
export enum AnimatableProperty {
  /** Which atlas frame to show */
  FRAME_INDEX = 'frameIndex',

  /** Transform rotation in radians */
  ROTATION = 'rotation',

  /** Transform X offset */
  OFFSET_X = 'offsetX',

  /** Transform Y offset */
  OFFSET_Y = 'offsetY',

  /** Transform X scale */
  SCALE_X = 'scaleX',

  /** Transform Y scale */
  SCALE_Y = 'scaleY',

  /** Layer opacity (0-1) */
  OPACITY = 'opacity',

  /** Layer visibility (treated as boolean: 0 = hidden, >0 = visible) */
  VISIBLE = 'visible',

  /** Tint color red component */
  TINT_R = 'tintR',

  /** Tint color green component */
  TINT_G = 'tintG',

  /** Tint color blue component */
  TINT_B = 'tintB',

  /** Tint color alpha component */
  TINT_A = 'tintA',

  /** For Astortion-style skin variant switching */
  LOOKUP_VARIANT = 'lookupVariant',
}

/**
 * Loop modes for animation clips.
 */
export type LoopMode = 'none' | 'loop' | 'ping-pong';

/**
 * Data structure for frame tags.
 * Tags mark specific frames for controlled transitions.
 */
export type FrameTagData = {
  /** Tag name, e.g., 'feet-planted', 'can-interrupt', 'impact' */
  name: string;

  /** Which frames have this tag */
  frames: number[];
};

