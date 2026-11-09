/**
 * Component for appearance lookup textures (Astortion-style skins).
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { SpriteAtlasClass } from '../atlas';

/**
 * Component that defines the lookup texture for UV-mapped rendering.
 *
 * This is on the parent entity and applies to all UV-mapped child layers.
 * The lookup atlas contains the actual colors/appearance that the UV map
 * references.
 *
 * Variants allow swapping skins without changing the UV map or animations.
 *
 * @example
 * ```typescript
 * const appearance = AppearanceLookupComponent.Builder.create()
 *   .withLookupAtlas(CharacterSkinDefaultAtlas)
 *   .withVariant('armored', CharacterSkinArmoredAtlas)
 *   .withVariant('zombie', CharacterSkinZombieAtlas)
 *   .withActiveVariant('armored')
 *   .build();
 * ```
 */
export class AppearanceLookupComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  constructor(
    /** Default lookup atlas */
    public readonly lookupAtlas: SpriteAtlasClass,
    /** Named variants (alternative skins) */
    public readonly variants: Map<string, SpriteAtlasClass>,
    /** Currently active variant (undefined = use default) */
    public readonly activeVariant: string | undefined,
  ) {
    super();
  }

  /**
   * Get the current lookup atlas (considering active variant).
   */
  getCurrentLookupAtlas(): SpriteAtlasClass {
    if (this.activeVariant && this.variants.has(this.activeVariant)) {
      return this.variants.get(this.activeVariant)!;
    }
    return this.lookupAtlas;
  }

  static Builder = class {
    _lookupAtlas: SpriteAtlasClass = null!;
    _variants: Map<string, SpriteAtlasClass> = new Map();
    _activeVariant?: string;

    static create(): InstanceType<typeof AppearanceLookupComponent.Builder> {
      return new this();
    }

    static fromData(data: {
      lookupAtlas: SpriteAtlasClass;
      variants?: Record<string, SpriteAtlasClass>;
      activeVariant?: string;
    }): InstanceType<typeof AppearanceLookupComponent.Builder> {
      const builder = this.create().withLookupAtlas(data.lookupAtlas).withActiveVariant(data.activeVariant);
      if (data.variants) {
        Object.entries(data.variants).forEach(([name, atlas]) => builder.withVariant(name, atlas));
      }
      return builder;
    }

    withLookupAtlas(atlas: SpriteAtlasClass): this {
      this._lookupAtlas = atlas;
      return this;
    }

    withVariant(name: string, atlas: SpriteAtlasClass): this {
      this._variants.set(name, atlas);
      return this;
    }

    withActiveVariant(name?: string): this {
      this._activeVariant = name;
      return this;
    }

    build(): AppearanceLookupComponent {
      return new AppearanceLookupComponent(this._lookupAtlas, new Map(this._variants), this._activeVariant);
    }
  };
}

