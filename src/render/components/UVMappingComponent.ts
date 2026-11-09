/**
 * Component for UV-mapped sprites (Astortion-style).
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { SpriteAtlasClass } from '../atlas';

/**
 * Component that marks a sprite layer as using UV-mapping.
 *
 * This is an additional component on child entities that have a SpriteLayerComponent.
 * The sprite layer's atlas contains UV-encoded frames where pixel values
 * represent UV coordinates into the map texture.
 *
 * @example
 * ```typescript
 * // On a child entity that has BodyLayer
 * entity.addComponent(
 *   UVMappingComponent.Builder.create()
 *     .withMapAtlas(CharacterBodyMapAtlas)
 *     .build()
 * );
 * ```
 */
export class UVMappingComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  constructor(
    /** Atlas containing the color reference map */
    public readonly mapAtlas: SpriteAtlasClass,
  ) {
    super();
  }

  static Builder = class {
    _mapAtlas: SpriteAtlasClass = null!;

    static create(): InstanceType<typeof UVMappingComponent.Builder> {
      return new this();
    }

    static fromData(data: { mapAtlas: SpriteAtlasClass }): InstanceType<typeof UVMappingComponent.Builder> {
      return this.create().withMapAtlas(data.mapAtlas);
    }

    withMapAtlas(atlas: SpriteAtlasClass): this {
      this._mapAtlas = atlas;
      return this;
    }

    build(): UVMappingComponent {
      return new UVMappingComponent(this._mapAtlas);
    }
  };
}

