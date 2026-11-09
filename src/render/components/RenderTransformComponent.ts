/**
 * Component for 2D transform properties.
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { DEFAULT_TRANSFORM_2D, Transform2D } from '../types';

/**
 * Component that stores 2D transform properties for an entity.
 *
 * @example
 * ```typescript
 * const transform = RenderTransformComponent.Builder.create()
 *   .withTranslate(100, 200)
 *   .withScale(2, 2)
 *   .withRotation(Math.PI / 4)
 *   .build();
 * ```
 */
export class RenderTransformComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  constructor(public readonly transform: Transform2D) {
    super();
  }

  static Builder = class {
    _transform: Transform2D = { ...DEFAULT_TRANSFORM_2D };

    static create(): InstanceType<typeof RenderTransformComponent.Builder> {
      return new this();
    }

    static fromData(data: { transform: Transform2D }): InstanceType<typeof RenderTransformComponent.Builder> {
      return this.create().withTransform(data.transform);
    }

    withTransform(t: Transform2D): this {
      this._transform = { ...t };
      return this;
    }

    withTranslate(x: number, y: number): this {
      this._transform.translateX = x;
      this._transform.translateY = y;
      return this;
    }

    withRotation(radians: number): this {
      this._transform.rotation = radians;
      return this;
    }

    withScale(x: number, y: number = x): this {
      this._transform.scaleX = x;
      this._transform.scaleY = y;
      return this;
    }

    withSkew(x: number, y: number): this {
      this._transform.skewX = x;
      this._transform.skewY = y;
      return this;
    }

    withOrigin(x: number, y: number): this {
      this._transform.originX = x;
      this._transform.originY = y;
      return this;
    }

    build(): RenderTransformComponent {
      return new RenderTransformComponent({ ...this._transform });
    }
  };
}

