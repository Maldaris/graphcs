/**
 * Component for render layer assignment and z-ordering.
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { EntityLayer, RenderLayerClass } from '../layers';

/**
 * Component that assigns an entity to a render layer with a z-index.
 *
 * Uses class references for type-safe layer assignment.
 *
 * @example
 * ```typescript
 * const layerComponent = RenderLayerComponent.Builder.create()
 *   .withLayer(EntityLayer)
 *   .withZIndex(100)
 *   .build();
 * ```
 */
export class RenderLayerComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  constructor(
    /** Class reference to the render layer */
    public readonly layer: RenderLayerClass,
    /** Z-index within the layer (higher = on top) */
    public readonly zIndex: number,
  ) {
    super();
  }

  static Builder = class {
    _layer: RenderLayerClass = EntityLayer;
    _zIndex: number = 0;

    static create(): InstanceType<typeof RenderLayerComponent.Builder> {
      return new this();
    }

    static fromData(data: {
      layer: RenderLayerClass;
      zIndex: number;
    }): InstanceType<typeof RenderLayerComponent.Builder> {
      return this.create().withLayer(data.layer).withZIndex(data.zIndex);
    }

    withLayer(layer: RenderLayerClass): this {
      this._layer = layer;
      return this;
    }

    withZIndex(z: number): this {
      this._zIndex = z;
      return this;
    }

    build(): RenderLayerComponent {
      return new RenderLayerComponent(this._layer, this._zIndex);
    }
  };
}

