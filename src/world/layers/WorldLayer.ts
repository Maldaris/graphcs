/**
 * Decorator for registering world layer classes.
 * 
 * WorldLayers define the physical ordering of entities for:
 * - Click/interaction priority (higher layer = clicked first)
 * - Placement conflict detection
 * - Spatial queries sorted by layer
 * 
 * @example
 * ```typescript
 * @WorldLayer({ order: 0 })
 * export class FloorWorldLayer {}
 * 
 * @WorldLayer({ order: 100 })
 * export class WallWorldLayer {}
 * 
 * @WorldLayer({ order: 200 })
 * export class ItemWorldLayer {}
 * 
 * @WorldLayer({ order: 300 })
 * export class CharacterWorldLayer {}
 * ```
 */

import 'reflect-metadata';
import { WORLD_LAYER_KEY, WorldLayerRegistry } from './WorldLayerRegistry';
import { WorldLayerClass, WorldLayerOptions } from './types';

/**
 * Decorator that registers a class as a world layer.
 * 
 * @param options - Layer options including order
 */
export function WorldLayer(options: WorldLayerOptions): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    Reflect.defineMetadata(WORLD_LAYER_KEY, options, target);
    WorldLayerRegistry.register(target as unknown as WorldLayerClass, options);
    return target;
  };
}
