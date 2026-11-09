/**
 * Registry for world layer classes.
 * Maintains layer ordering for click handling, placement, and spatial queries.
 * 
 * This mirrors RenderLayerRegistry but is specifically for physical/spatial
 * relationships, not visual ordering.
 */

import { WorldLayerClass, WorldLayerOptions } from './types';

/**
 * Metadata key for world layer decorator.
 */
export const WORLD_LAYER_KEY = Symbol('graphcs:world_layer');

/**
 * Registry that tracks all registered world layers and their sort order.
 */
export class WorldLayerRegistry {
  private static _layers = new Map<WorldLayerClass, WorldLayerOptions>();
  private static _byName = new Map<string, WorldLayerClass>();
  private static _sortedLayers: WorldLayerClass[] = [];

  /**
   * Register a world layer class.
   * Called automatically by the @WorldLayer decorator.
   */
  static register(layerClass: WorldLayerClass, options: WorldLayerOptions): void {
    this._layers.set(layerClass, options);
    this._byName.set(layerClass.name, layerClass);
    this._rebuildSortOrder();
  }

  /**
   * Get the order for a layer class.
   * Returns 0 if layer is undefined or not registered.
   */
  static getOrder(layerClass: WorldLayerClass | undefined): number {
    if (!layerClass) return 0;
    return this._layers.get(layerClass)?.order ?? 0;
  }

  /**
   * Get a layer class by its name.
   * Used for deserialization.
   */
  static getByName(name: string): WorldLayerClass | undefined {
    return this._byName.get(name);
  }

  /**
   * Get all registered layers in sorted order (lowest to highest).
   */
  static getSortedLayers(): readonly WorldLayerClass[] {
    return this._sortedLayers;
  }

  /**
   * Check if a layer class is registered.
   */
  static isRegistered(layerClass: WorldLayerClass): boolean {
    return this._layers.has(layerClass);
  }

  /**
   * Get options for a layer class.
   */
  static getOptions(layerClass: WorldLayerClass): WorldLayerOptions | undefined {
    return this._layers.get(layerClass);
  }

  /**
   * Check if a layer is exclusive (only one entity per position).
   * Returns true if layer is undefined or not registered (safe default).
   */
  static isExclusive(layerClass: WorldLayerClass | undefined): boolean {
    if (!layerClass) return true;
    return this._layers.get(layerClass)?.exclusive ?? true;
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
    this._byName.clear();
    this._sortedLayers = [];
  }
}
