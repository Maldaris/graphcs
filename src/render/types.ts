/**
 * Core rendering types for GraphCS.
 * These define the data structures used by render components and commands.
 */

/**
 * Blend modes for sprite compositing.
 */
export enum BlendMode {
  NORMAL = 'normal',
  MULTIPLY = 'multiply',
  SCREEN = 'screen',
  OVERLAY = 'overlay',
  ADD = 'add',
  SUBTRACT = 'subtract',
}

/**
 * Sprite directions for directional atlases.
 * Values match common sprite sheet conventions (BYOND/DMI ordering).
 */
export enum SpriteDirection {
  SOUTH = 0,
  NORTH = 1,
  EAST = 2,
  WEST = 3,
  SOUTHEAST = 4,
  SOUTHWEST = 5,
  NORTHEAST = 6,
  NORTHWEST = 7,
}

/**
 * Color with alpha channel.
 * All values are in range [0, 1].
 */
export type ColorRGBA = {
  r: number;
  g: number;
  b: number;
  a: number;
};

/**
 * 2D transform components.
 * Rotation is in radians.
 * Origin is normalized (0-1) relative to sprite bounds.
 */
export type Transform2D = {
  translateX: number;
  translateY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  skewX: number;
  skewY: number;
  originX: number;
  originY: number;
};

/**
 * Default identity transform with centered origin.
 * This object is frozen to prevent accidental mutation.
 */
export const DEFAULT_TRANSFORM_2D: Readonly<Transform2D> = Object.freeze({
  translateX: 0,
  translateY: 0,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  skewX: 0,
  skewY: 0,
  originX: 0.5,
  originY: 0.5,
});

/**
 * Pixel region within an atlas image.
 */
export type PixelRegion = {
  x: number;
  y: number;
  w: number;
  h: number;
};

