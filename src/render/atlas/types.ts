/**
 * Type definitions for the sprite atlas system.
 */

import { PixelRegion } from '../types';

/**
 * Type representing a sprite atlas class.
 * Used for type-safe atlas references instead of strings.
 */
export type SpriteAtlasClass = {
  new (): unknown;
  readonly name: string;
};

/**
 * Options for the @SpriteAtlas decorator.
 */
export type SpriteAtlasOptions = {
  /**
   * Path to the image file for this atlas.
   */
  assetPath: string;

  /**
   * Optional frame width for grid-based atlases.
   */
  frameWidth?: number;

  /**
   * Optional frame height for grid-based atlases.
   */
  frameHeight?: number;

  /**
   * Whether this atlas supports bitmask smoothing (autotiling).
   * When true, entities using this atlas will be considered for
   * smoothing calculations with adjacent tiles of the same atlas.
   * @default false
   */
  smoothable?: boolean;
};

/**
 * Single frame definition within a sprite state.
 */
export type SpriteFrameDef = {
  /**
   * Pixel region of this frame in the atlas.
   */
  region: PixelRegion;

  /**
   * Optional frame-specific timing in milliseconds.
   */
  delay?: number;

  /**
   * Optional per-frame attachment positions.
   * Used for animated attachment points (e.g., hand position changes during walk cycle).
   * Keys are slot names, values are { x, y } offsets from the sprite's origin.
   */
  attachments?: Record<string, { x: number; y: number }>;
};

/**
 * State definition for an animation state.
 */
export type SpriteStateDef = {
  /**
   * Name of this state.
   */
  name: string;

  /**
   * Array of frames in this state.
   */
  frames: SpriteFrameDef[];

  /**
   * Number of directional variants (1, 4, or 8).
   */
  directions?: 1 | 4 | 8;
};

/**
 * Reference to a defined sprite state.
 * Returned by defineState() for type-safe state references.
 */
export type SpriteStateRef = {
  stateName: string;
  frames: SpriteFrameDef[];
  directions: number;
};

