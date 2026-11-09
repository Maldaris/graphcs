/**
 * Render layers module.
 * Exports the decorator, registry, types, and built-in layer classes.
 */

export { RenderLayer } from './RenderLayer';
export { RenderLayerRegistry, RENDER_LAYER_KEY } from './RenderLayerRegistry';
export type { RenderLayerClass, RenderLayerOptions } from './types';

// Built-in render layers
import { RenderLayer } from './RenderLayer';

/**
 * Background layer - rendered first, behind everything.
 */
@RenderLayer({ order: 0 })
export class BackgroundLayer {}


/**
 * Terrain layer - ground, floors, tiles.
 */
@RenderLayer({ order: 100 })
export class TerrainLayer {}

/**
 * Entity layer - characters, objects, items.
 */
@RenderLayer({ order: 200 })
export class EntityLayer {}

/**
 * Effects layer - particles, lighting effects.
 */
@RenderLayer({ order: 300 })
export class EffectsLayer {}

/**
 * Area layer - area boundaries, rendered above terrain.
 * Used for atmospheric volume overlays in the editor.
 */
@RenderLayer({ order: 350 })
export class AreaLayer {}

/**
 * Selection layer - selection overlays, rendered above entities.
 * Used for editor selection highlighting.
 */
@RenderLayer({ order: 450 })
export class SelectionLayer {}


/**
 * UI World layer - UI elements anchored to world positions.
 */
@RenderLayer({ order: 400 })
export class UIWorldLayer {}

/**
 * UI Screen layer - UI elements in screen space.
 */
@RenderLayer({ order: 500 })
export class UIScreenLayer {}

/**
 * UI Render layer - UI elements like progress bars, labels, tooltips.
 * Renders above world content but below HUD overlay.
 */
@RenderLayer({ order: 1000 })
export class UIRenderLayer {}
