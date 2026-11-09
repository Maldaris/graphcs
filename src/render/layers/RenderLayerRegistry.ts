/**
 * Registry for render layer classes.
 * Maintains sorted order for efficient iteration during rendering.
 */

import { RenderLayerClass, RenderLayerOptions } from './types';

/**
 * Metadata key for render layer decorator.
 */
export const RENDER_LAYER_KEY = Symbol('graphcs:render_layer');

/**
 * Registry that tracks all registered render layers and their sort order.
 */
export class RenderLayerRegistry {
  private static _layers = new Map<RenderLayerClass, RenderLayerOptions>();
  private static _sortedLayers: RenderLayerClass[] = [];

  /**
   * Register a render layer class.
   * Called automatically by the @RenderLayer decorator.
   */
  static register(layerClass: RenderLayerClass, options: RenderLayerOptions): void {
    this._layers.set(layerClass, options);
    this._rebuildSortOrder();
  }

  /**
   * Get the render order for a layer class.
   */
  static getOrder(layerClass: RenderLayerClass): number {
    return this._layers.get(layerClass)?.order ?? 0;
  }

  /**
   * Get all registered layers in sorted render order.
   */
  static getSortedLayers(): readonly RenderLayerClass[] {
    return this._sortedLayers;
  }

  /**
   * Check if a layer class is registered.
   */
  static isRegistered(layerClass: RenderLayerClass): boolean {
    return this._layers.has(layerClass);
  }

  /**
   * Get options for a layer class.
   */
  static getOptions(layerClass: RenderLayerClass): RenderLayerOptions | undefined {
    return this._layers.get(layerClass);
  }

  /**
   * Rebuild the sorted layer array.
   */
  private static _rebuildSortOrder(): void {
    this._sortedLayers = [...this._layers.entries()]
      .sort((a, b) => a[1].order - b[1].order)
      .map(([cls]) => cls);
  }

  /**
   * Clear all registered layers.
   * Primarily for testing.
   */
  static clear(): void {
    this._layers.clear();
    this._sortedLayers = [];
  }
}

