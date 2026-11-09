/**
 * Registry for sprite atlas classes.
 */

import { SpriteAtlasClass, SpriteAtlasOptions } from './types';

/**
 * Metadata key for sprite atlas decorator.
 */
export const SPRITE_ATLAS_KEY = Symbol('graphcs:sprite_atlas');

/**
 * Registry that tracks all registered sprite atlases.
 */
export class SpriteAtlasRegistry {
  private static _atlases = new Map<SpriteAtlasClass, SpriteAtlasOptions>();
  private static _byName = new Map<string, SpriteAtlasClass>();

  /**
   * Register a sprite atlas class.
   * Called automatically by the @SpriteAtlas decorator.
   */
  static register(atlasClass: SpriteAtlasClass, options: SpriteAtlasOptions): void {
    this._atlases.set(atlasClass, options);
    this._byName.set(atlasClass.name, atlasClass);
  }

  /**
   * Get an atlas class by its name.
   * Used for network deserialization.
   */
  static getByName(name: string): SpriteAtlasClass | undefined {
    return this._byName.get(name);
  }

  /**
   * Get the asset path for an atlas class.
   */
  static getAssetPath(atlasClass: SpriteAtlasClass): string | undefined {
    return this._atlases.get(atlasClass)?.assetPath;
  }

  /**
   * Get options for an atlas class.
   */
  static get(atlasClass: SpriteAtlasClass): SpriteAtlasOptions | undefined {
    return this._atlases.get(atlasClass);
  }

  /**
   * Check if an atlas class is registered.
   */
  static isRegistered(atlasClass: SpriteAtlasClass): boolean {
    return this._atlases.has(atlasClass);
  }

  /**
   * Check if an atlas supports bitmask smoothing.
   */
  static isSmoothable(atlasClass: SpriteAtlasClass): boolean {
    return this._atlases.get(atlasClass)?.smoothable ?? false;
  }

  /**
   * Get all registered atlas classes.
   */
  static getAll(): readonly SpriteAtlasClass[] {
    return [...this._atlases.keys()];
  }

  /**
   * Clear all registered atlases.
   * Primarily for testing.
   */
  static clear(): void {
    this._atlases.clear();
    this._byName.clear();
  }
}

