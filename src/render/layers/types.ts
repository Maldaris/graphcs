/**
 * Type definitions for the render layer system.
 */

/**
 * Type representing a render layer class.
 * Used for type-safe layer references instead of strings.
 */
export type RenderLayerClass = {
  new (): unknown;
  readonly name: string;
};

/**
 * Options for the @RenderLayer decorator.
 */
export type RenderLayerOptions = {
  /**
   * Global sort order for this layer.
   * Lower values are rendered first (behind higher values).
   */
  order: number;
};

