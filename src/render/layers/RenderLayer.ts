/**
 * @RenderLayer decorator for defining render layer classes.
 */

import { RenderLayerRegistry, RENDER_LAYER_KEY } from './RenderLayerRegistry';
import { RenderLayerOptions } from './types';

/**
 * Decorator that registers a class as a render layer.
 *
 * @example
 * ```typescript
 * @RenderLayer({ order: 100 })
 * export class TerrainLayer {}
 *
 * @RenderLayer({ order: 200 })
 * export class EntityLayer {}
 * ```
 */
export function RenderLayer(options: RenderLayerOptions): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    Reflect.defineMetadata(RENDER_LAYER_KEY, options, target);
    RenderLayerRegistry.register(target as unknown as { new (): unknown; readonly name: string }, options);
    return target;
  };
}

