/**
 * 2D affine transform for scope coordinate spaces.
 * Composes translate, rotate, and scale for nested scope hierarchies.
 */
export type Point2D = {
  x: number;
  y: number;
};

export type AffineTransform = {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
};

export const IDENTITY_TRANSFORM: Readonly<AffineTransform> = Object.freeze({
  x: 0,
  y: 0,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
});

export const AffineTransformUtils = {
  create(
    x = 0,
    y = 0,
    rotation = 0,
    scaleX = 1,
    scaleY = 1,
  ): AffineTransform {
    return { x, y, rotation, scaleX, scaleY };
  },

  clone(transform: AffineTransform): AffineTransform {
    return { ...transform };
  },

  compose(outer: AffineTransform, inner: AffineTransform): AffineTransform {
    const cos = Math.cos(outer.rotation);
    const sin = Math.sin(outer.rotation);
    const scaledX = inner.x * outer.scaleX;
    const scaledY = inner.y * outer.scaleY;
    const rotatedX = scaledX * cos - scaledY * sin;
    const rotatedY = scaledX * sin + scaledY * cos;

    return {
      x: outer.x + rotatedX,
      y: outer.y + rotatedY,
      rotation: outer.rotation + inner.rotation,
      scaleX: outer.scaleX * inner.scaleX,
      scaleY: outer.scaleY * inner.scaleY,
    };
  },

  apply(transform: AffineTransform, point: Point2D): Point2D {
    const cos = Math.cos(transform.rotation);
    const sin = Math.sin(transform.rotation);
    const scaledX = point.x * transform.scaleX;
    const scaledY = point.y * transform.scaleY;

    return {
      x: transform.x + scaledX * cos - scaledY * sin,
      y: transform.y + scaledX * sin + scaledY * cos,
    };
  },

  invert(transform: AffineTransform): AffineTransform {
    const cos = Math.cos(-transform.rotation);
    const sin = Math.sin(-transform.rotation);
    const invScaleX = transform.scaleX === 0 ? 0 : 1 / transform.scaleX;
    const invScaleY = transform.scaleY === 0 ? 0 : 1 / transform.scaleY;
    const dx = -transform.x;
    const dy = -transform.y;
    const unrotatedX = dx * cos - dy * sin;
    const unrotatedY = dx * sin + dy * cos;

    return {
      x: unrotatedX * invScaleX,
      y: unrotatedY * invScaleY,
      rotation: -transform.rotation,
      scaleX: invScaleX,
      scaleY: invScaleY,
    };
  },

  toTransform2D(transform: AffineTransform): {
    translateX: number;
    translateY: number;
    rotation: number;
    scaleX: number;
    scaleY: number;
    skewX: number;
    skewY: number;
    originX: number;
    originY: number;
  } {
    return {
      translateX: transform.x,
      translateY: transform.y,
      rotation: transform.rotation,
      scaleX: transform.scaleX,
      scaleY: transform.scaleY,
      skewX: 0,
      skewY: 0,
      originX: 0,
      originY: 0,
    };
  },
};
