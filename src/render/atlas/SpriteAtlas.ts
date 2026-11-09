/**
 * @SpriteAtlas decorator for defining sprite atlas classes.
 */

import { SpriteAtlasRegistry, SPRITE_ATLAS_KEY } from './SpriteAtlasRegistry';
import { SpriteAtlasOptions } from './types';

/**
 * Decorator that registers a class as a sprite atlas.
 *
 * @example
 * ```typescript
 * @SpriteAtlas({ assetPath: 'assets/sprites/character/body.png' })
 * export class CharacterBodyAtlas {
 *   static readonly idle = defineState('idle', {
 *     frames: [
 *       { region: { x: 0, y: 0, w: 32, h: 32 } },
 *     ],
 *     directions: 4,
 *   });
 * }
 * ```
 */
export function SpriteAtlas(options: SpriteAtlasOptions): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    Reflect.defineMetadata(SPRITE_ATLAS_KEY, options, target);
    SpriteAtlasRegistry.register(target as unknown as { new (): unknown; readonly name: string }, options);
    return target;
  };
}

