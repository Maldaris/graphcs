/**
 * Registry module exports.
 */

export { UIComponentRegistry } from './UIComponentRegistry';
export type { UIComponentFactory } from './UIComponentRegistry';

export { RenderSystemRegistry, RenderedBy } from './RenderSystemRegistry';
export type { RendererFactory } from './RenderSystemRegistry';

import { RenderSystemRegistry } from './RenderSystemRegistry';
import type { IRenderer } from '../interfaces/IRenderer';

/**
 * Interface for objects that can register renderers.
 * Matches ReplicatedWorld.registerRenderer signature.
 */
interface RendererRegistrar {
  registerRenderer(renderer: IRenderer): void;
}

/**
 * Load all declaratively-registered render systems into a world.
 * 
 * This instantiates renderers for all components decorated with @RenderedBy
 * and registers them with the provided world/registrar.
 * 
 * @param world - Object with registerRenderer method (typically ReplicatedWorld)
 * 
 * @example
 * ```typescript
 * // In client initialization
 * this.world = ReplicatedWorldBuilder.create()
 *   .withRenderBackend(this.renderBackend)
 *   .build();
 * 
 * loadRenderSystems(this.world);
 * ```
 */
export function loadRenderSystems(world: RendererRegistrar): void {
  const renderers = RenderSystemRegistry.createRenderers();
  for (const renderer of renderers) {
    world.registerRenderer(renderer);
  }
}

