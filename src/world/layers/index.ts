/**
 * World layers module.
 * Exports the decorator, registry, types, serializer.
 * 
 * Note: Standard layer classes (FloorWorldLayer, WallWorldLayer, etc.) 
 * are defined in gameplay-core, not here, to avoid circular dependencies.
 */

export { WorldLayer } from './WorldLayer';
export { WorldLayerRegistry, WORLD_LAYER_KEY } from './WorldLayerRegistry';
export { WorldLayerSerializer } from './WorldLayerSerializer';
export type { WorldLayerClass, WorldLayerOptions } from './types';
