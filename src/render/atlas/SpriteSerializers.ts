/**
 * Serializers for sprite-related types.
 * Used with @NetworkField() for network serialization of sprite components.
 */

import { FieldSerializer } from '../../serialization/fields';
import { SpriteAtlasClass, SpriteStateRef, SpriteFrameDef } from './types';
import { SpriteAtlasRegistry } from './SpriteAtlasRegistry';

/**
 * Serialized form of a SpriteAtlasClass reference.
 */
type SerializedAtlas = string; // Just the class name

/**
 * Serialized form of a SpriteStateRef.
 */
type SerializedState = {
  stateName: string;
  frames: SpriteFrameDef[];
  directions: number;
};

/**
 * Serializer for SpriteAtlasClass references.
 * Converts class references to/from their string names.
 *
 * @example
 * ```typescript
 * @NetworkField({ serializer: SpriteAtlasSerializer })
 * public atlas: SpriteAtlasClass;
 * ```
 */
export const SpriteAtlasSerializer: FieldSerializer<SpriteAtlasClass> = {
  serialize(value: SpriteAtlasClass): SerializedAtlas {
    return value.name;
  },

  deserialize(value: unknown): SpriteAtlasClass {
    const name = value as string;
    const atlasClass = SpriteAtlasRegistry.getByName(name);
    if (!atlasClass) {
      throw new Error(
        `SpriteAtlas '${name}' not found in registry. ` +
          `Make sure the atlas class is imported on both server and client.`,
      );
    }
    return atlasClass;
  },
};

/**
 * Serializer for SpriteStateRef objects.
 * Preserves the full state definition for network transfer.
 *
 * Note: The state contains frame regions which are needed for rendering.
 * We serialize the full state rather than just the name because the
 * client needs the frame data to render.
 *
 * @example
 * ```typescript
 * @NetworkField({ serializer: SpriteStateSerializer })
 * public state: SpriteStateRef;
 * ```
 */
export const SpriteStateSerializer: FieldSerializer<SpriteStateRef> = {
  serialize(value: SpriteStateRef): SerializedState {
    return {
      stateName: value.stateName,
      frames: [...value.frames], // Convert readonly to mutable for JSON
      directions: value.directions,
    };
  },

  deserialize(value: unknown): SpriteStateRef {
    const data = value as SerializedState;
    return {
      stateName: data.stateName,
      frames: data.frames,
      directions: data.directions,
    };
  },
};

