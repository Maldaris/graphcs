/**
 * Serializer for WorldLayerClass references.
 * 
 * Converts class references to/from their string names for network serialization.
 */

import { FieldSerializer } from '../../serialization/fields';
import { WorldLayerClass } from './types';
import { WorldLayerRegistry } from './WorldLayerRegistry';

/**
 * Serializer for WorldLayerClass references.
 * Converts class references to/from their string names.
 *
 * @example
 * ```typescript
 * @NetworkField({ serializer: WorldLayerSerializer })
 * public layer: WorldLayerClass;
 * ```
 */
export const WorldLayerSerializer: FieldSerializer<WorldLayerClass> = {
  serialize(value: WorldLayerClass): string {
    return value.name;
  },

  deserialize(value: unknown): WorldLayerClass {
    const name = value as string;
    const layerClass = WorldLayerRegistry.getByName(name);
    if (!layerClass) {
      throw new Error(
        `WorldLayer '${name}' not found in registry. ` +
          `Make sure the layer class is imported on both server and client.`,
      );
    }
    return layerClass;
  },
};
