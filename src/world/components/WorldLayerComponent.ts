/**
 * WorldLayerComponent - Specifies the physical layer for entities in the game world.
 * 
 * Used for:
 * - Click/interaction priority (higher layer = clicked first)
 * - Spatial projection layer indexing
 * - Placement conflict detection
 * 
 * Unlike RenderLayerComponent (which handles visual ordering including UI),
 * WorldLayerComponent only applies to physical entities.
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { Networked, NetworkField } from '../../serialization/registry';
import { AutoserdesBuilder, DeserializedData } from '../../serialization/types';
import { WorldLayerClass } from '../layers/types';
import { WorldLayerSerializer } from '../layers/WorldLayerSerializer';

// Placeholder default layer - actual layers defined in gameplay-core
// This will be overwritten by the actual default when layers are registered
let DefaultWorldLayer: WorldLayerClass = class DefaultWorldLayer {};

/**
 * Set the default world layer class.
 * Called by gameplay-core when layers are registered.
 */
export function setDefaultWorldLayer(layer: WorldLayerClass): void {
  DefaultWorldLayer = layer;
}

/**
 * Get the current default world layer class.
 */
export function getDefaultWorldLayer(): WorldLayerClass {
  return DefaultWorldLayer;
}

/**
 * Component that identifies which world layer an entity belongs to.
 * 
 * @example
 * ```typescript
 * // Floor entity on layer 0
 * .withComponent(WorldLayerComponent, b => b.withLayer(FloorWorldLayer), true)
 * 
 * // Wall entity on layer 100
 * .withComponent(WorldLayerComponent, b => b.withLayer(WallWorldLayer), true)
 * 
 * // Item on layer 200
 * .withComponent(WorldLayerComponent, b => b.withLayer(ItemWorldLayer), true)
 * ```
 */
@Networked()
export class WorldLayerComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.NONE;

  /** The world layer class this entity belongs to */
  @NetworkField({ serializer: WorldLayerSerializer })
  readonly layer: WorldLayerClass;

  constructor(layer: WorldLayerClass) {
    super();
    this.layer = layer;
  }

  static Builder = class implements AutoserdesBuilder<WorldLayerComponent> {
    _layer: WorldLayerClass = DefaultWorldLayer;

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create().withLayer(data.layer as WorldLayerClass);
    }

    withLayer(layer: WorldLayerClass) {
      this._layer = layer;
      return this;
    }

    build() {
      return new WorldLayerComponent(this._layer);
    }
  };
}
