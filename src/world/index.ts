/**
 * World module - Physical/spatial layer system for game entities.
 * 
 * Exports layers (decorator, registry, types) and components (WorldLayerComponent).
 */

// Layers
export {
  WorldLayer,
  WorldLayerRegistry,
  WorldLayerSerializer,
  WORLD_LAYER_KEY,
} from './layers';
export type { WorldLayerClass, WorldLayerOptions } from './layers';

// Components
export {
  WorldLayerComponent,
  setDefaultWorldLayer,
  getDefaultWorldLayer,
} from './components';
