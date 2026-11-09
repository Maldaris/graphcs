/**
 * Type definitions for the world layer system.
 * 
 * WorldLayers define physical/spatial relationships for entities in the game world.
 * Unlike RenderLayers (which handle visual ordering including UI), WorldLayers
 * only apply to physical entities (floors, walls, items, characters).
 */

/**
 * Type representing a world layer class.
 * Used for type-safe layer references instead of strings.
 */
export type WorldLayerClass = new () => object;

/**
 * Options for the @WorldLayer decorator.
 */
export type WorldLayerOptions = {
  /**
   * Layer order - higher values are "on top" for click priority.
   * Lower values are rendered/placed first (behind higher values).
   * 
   * Standard orders:
   * - 0: Floor
   * - 100: Wall  
   * - 200: Item
   * - 300: Character
   */
  order: number;
  
  /**
   * Whether this layer allows only one entity per position.
   * - true (default): Placement blocked if layer+position occupied
   * - false: Multiple entities can share same position
   * 
   * Use exclusive: true for turfs (floors, walls).
   * Use exclusive: false for items and characters that can stack.
   */
  exclusive?: boolean;
};
