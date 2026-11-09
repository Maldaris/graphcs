/**
 * Sprite atlas module.
 * Exports the decorator, registry, state helper, and types.
 */

export { SpriteAtlas } from './SpriteAtlas';
export { SpriteAtlasRegistry, SPRITE_ATLAS_KEY } from './SpriteAtlasRegistry';
export { defineState } from './SpriteState';
export { SpriteAtlasSerializer, SpriteStateSerializer } from './SpriteSerializers';
export type {
  SpriteAtlasClass,
  SpriteAtlasOptions,
  SpriteFrameDef,
  SpriteStateDef,
  SpriteStateRef,
} from './types';

