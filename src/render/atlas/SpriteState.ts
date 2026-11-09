/**
 * Helper for defining sprite states on atlas classes.
 */

import { SpriteFrameDef, SpriteStateDef, SpriteStateRef } from './types';

/**
 * Define a sprite state for use as a static property on an atlas class.
 *
 * @param name - The name of the state
 * @param def - The state definition (frames and optional directions)
 * @returns A frozen SpriteStateRef for type-safe referencing
 *
 * @example
 * ```typescript
 * @SpriteAtlas({ assetPath: 'assets/character.png' })
 * export class CharacterAtlas {
 *   static readonly idle = defineState('idle', {
 *     frames: [
 *       { region: { x: 0, y: 0, w: 32, h: 32 }, delay: 200 },
 *       { region: { x: 32, y: 0, w: 32, h: 32 }, delay: 200 },
 *     ],
 *     directions: 4,
 *   });
 *
 *   static readonly walk = defineState('walk', {
 *     frames: [
 *       { region: { x: 0, y: 32, w: 32, h: 32 } },
 *       { region: { x: 32, y: 32, w: 32, h: 32 } },
 *       { region: { x: 64, y: 32, w: 32, h: 32 } },
 *       { region: { x: 96, y: 32, w: 32, h: 32 } },
 *     ],
 *     directions: 4,
 *   });
 * }
 * ```
 */
export function defineState(name: string, def: Omit<SpriteStateDef, 'name'>): SpriteStateRef {
  const stateRef: SpriteStateRef = {
    stateName: name,
    frames: Object.freeze([...def.frames]) as SpriteFrameDef[],
    directions: def.directions ?? 1,
  };

  return Object.freeze(stateRef);
}

