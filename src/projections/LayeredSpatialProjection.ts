/**
 * LayeredSpatialProjection - Spatial projection with per-layer caching.
 * 
 * Maintains separate spatial grids for each WorldLayer, enabling O(1)
 * layer-specific queries without sorting.
 * 
 * @example
 * ```typescript
 * const spatial = new LayeredSpatialProjection(PositionComponent, 50);
 * world.registerProjection(spatial);
 * 
 * // O(1) layer-specific lookup
 * const items = spatial.getEntitiesAt(x, y, ItemWorldLayer);
 * 
 * // Get all layers sorted (when needed)
 * const sorted = spatial.getEntitiesSortedByLayer(x, y);
 * ```
 */

import { Entity } from '../core/Entity';
import { DirtyFlag } from '../core/DirtyFlag';
import { EntityId } from '../utils/EntityId';
import { BaseProjection, EntityWalk, EntityWalkResult } from './Projection';
import { SpatialComponent, SpatialComponentClass } from './SpatialProjection';
import { WorldLayerClass, WorldLayerRegistry } from '../world/layers';
import { WorldLayerComponent } from '../world/components/WorldLayerComponent';

/**
 * Cell coordinate key format
 */
type CellKey = string;

/**
 * Spatial projection with per-layer caching.
 * Maintains separate spatial grids for each WorldLayer.
 */
export class LayeredSpatialProjection<T extends SpatialComponent = SpatialComponent> extends BaseProjection {
  /** Separate spatial grid per WorldLayer (null key = no layer) */
  private _layerGrids: Map<WorldLayerClass | null, Map<CellKey, Set<EntityId>>> = new Map();
  
  /** Map of entity IDs to their current cell key and layer */
  private _entityPositions: Map<EntityId, { cellKey: CellKey; layer: WorldLayerClass | null }> = new Map();
  
  /** Cell size for spatial partitioning */
  private _cellSize: number;
  
  /** The component class to use for spatial lookups */
  private _componentClass: SpatialComponentClass<T>;

  /**
   * Create a new layered spatial projection
   * @param componentClass The component class to use for spatial lookups (must have x, y, z)
   * @param cellSize Size of each grid cell for spatial partitioning (default: 10)
   */
  constructor(
    componentClass: SpatialComponentClass<T>,
    cellSize: number = 10
  ) {
    super(DirtyFlag.POSITION);
    this._componentClass = componentClass;
    this._cellSize = cellSize;
  }

  /**
   * Get the cell size used by this projection
   */
  get cellSize(): number {
    return this._cellSize;
  }

  /**
   * Get the cell key for coordinates
   */
  private _getCellKey(x: number, y: number, z: number = 0): CellKey {
    const cellX = Math.floor(x / this._cellSize);
    const cellY = Math.floor(y / this._cellSize);
    const cellZ = Math.floor(z / this._cellSize);
    return `${cellX},${cellY},${cellZ}`;
  }

  /**
   * Get or create a grid for a specific layer
   */
  private _getOrCreateLayerGrid(layer: WorldLayerClass | null): Map<CellKey, Set<EntityId>> {
    let grid = this._layerGrids.get(layer);
    if (!grid) {
      grid = new Map();
      this._layerGrids.set(layer, grid);
    }
    return grid;
  }

  /**
   * Get entities at position for a specific WorldLayer.
   * O(1) lookup - no sorting needed.
   * 
   * @param x X coordinate
   * @param y Y coordinate
   * @param layer Optional WorldLayer class to filter by. If omitted, returns entities without a layer.
   * @param z Z coordinate (optional)
   * @returns Set of entity IDs at the position for the specified layer
   */
  getEntitiesAt(x: number, y: number, layer?: WorldLayerClass, z: number = 0): ReadonlySet<EntityId> {
    const cellKey = this._getCellKey(x, y, z);
    const grid = this._layerGrids.get(layer ?? null);
    return grid?.get(cellKey) ?? new Set();
  }

  /**
   * Get entities at position across ALL layers.
   * Returns the union of entities from all layers.
   * 
   * @param x X coordinate
   * @param y Y coordinate
   * @param z Z coordinate (optional)
   * @returns Set of entity IDs at the position
   */
  getAllEntitiesAt(x: number, y: number, z: number = 0): Set<EntityId> {
    const cellKey = this._getCellKey(x, y, z);
    const result = new Set<EntityId>();
    
    for (const grid of this._layerGrids.values()) {
      const cell = grid.get(cellKey);
      if (cell) {
        for (const id of cell) {
          result.add(id);
        }
      }
    }
    
    return result;
  }

  /**
   * Get entities at position across all layers, sorted by layer order (highest first).
   * Use when you need to check multiple layers in priority order.
   * 
   * @param x X coordinate
   * @param y Y coordinate
   * @param z Z coordinate (optional)
   * @returns Array of entity IDs sorted by layer order (highest/topmost first)
   */
  getEntitiesSortedByLayer(x: number, y: number, z: number = 0): EntityId[] {
    const cellKey = this._getCellKey(x, y, z);
    const result: Array<{ id: EntityId; order: number }> = [];
    
    for (const [layer, grid] of this._layerGrids) {
      const cell = grid.get(cellKey);
      if (cell) {
        const order = WorldLayerRegistry.getOrder(layer ?? undefined);
        for (const id of cell) {
          result.push({ id, order });
        }
      }
    }
    
    // Sort by layer order, highest first (topmost layer = first in array)
    return result.sort((a, b) => b.order - a.order).map(r => r.id);
  }

  /**
   * Get entities in a region for a specific layer
   * @param x X coordinate
   * @param y Y coordinate
   * @param layer Optional WorldLayer class to filter by
   * @param z Z coordinate (optional)
   * @param distance Number of cells to check in each direction (default: 1)
   * @returns Set of entity IDs in the region for the specified layer
   */
  getEntitiesInRegion(
    x: number, 
    y: number, 
    layer?: WorldLayerClass, 
    z: number = 0, 
    distance: number = 1
  ): Set<EntityId> {
    const result = new Set<EntityId>();
    const grid = this._layerGrids.get(layer ?? null);
    if (!grid) return result;
    
    const originCellX = Math.floor(x / this._cellSize);
    const originCellY = Math.floor(y / this._cellSize);
    const originCellZ = Math.floor(z / this._cellSize);
    
    for (let dx = -distance; dx <= distance; dx++) {
      for (let dy = -distance; dy <= distance; dy++) {
        for (let dz = -distance; dz <= distance; dz++) {
          const cellKey = `${originCellX + dx},${originCellY + dy},${originCellZ + dz}`;
          const cellEntities = grid.get(cellKey);
          if (cellEntities) {
            for (const entityId of cellEntities) {
              result.add(entityId);
            }
          }
        }
      }
    }
    
    return result;
  }

  /**
   * Update entity position - automatically routes to correct layer grid.
   * @param entity The entity to update
   */
  updateEntity(entity: Entity): void {
    const entityId = entity.id;
    
    // Remove from previous position/layer
    const previous = this._entityPositions.get(entityId);
    if (previous) {
      const prevGrid = this._layerGrids.get(previous.layer);
      if (prevGrid) {
        const cell = prevGrid.get(previous.cellKey);
        if (cell) {
          cell.delete(entityId);
          if (cell.size === 0) {
            prevGrid.delete(previous.cellKey);
          }
        }
      }
      this._entityPositions.delete(entityId);
    }
    
    // Get spatial component
    const spatialComponent = entity.getComponent(this._componentClass);
    if (!spatialComponent) return;
    
    // Get current layer
    const layerComponent = entity.getComponent(WorldLayerComponent);
    const layer = layerComponent?.layer ?? null;
    
    // Calculate cell key
    const { x, y, z = 0 } = spatialComponent;
    const cellKey = this._getCellKey(x, y, z);
    
    // Add to layer grid
    const grid = this._getOrCreateLayerGrid(layer);
    if (!grid.has(cellKey)) {
      grid.set(cellKey, new Set());
    }
    grid.get(cellKey)!.add(entityId);
    
    // Track position
    this._entityPositions.set(entityId, { cellKey, layer });
  }

  /**
   * Remove an entity from the spatial grid
   * @param entityId The ID of the entity to remove
   */
  removeEntity(entityId: EntityId): void {
    const position = this._entityPositions.get(entityId);
    if (position) {
      const grid = this._layerGrids.get(position.layer);
      if (grid) {
        const cell = grid.get(position.cellKey);
        if (cell) {
          cell.delete(entityId);
          if (cell.size === 0) {
            grid.delete(position.cellKey);
          }
        }
      }
      this._entityPositions.delete(entityId);
    }
  }

  /**
   * Clear the entire spatial grid
   */
  clear(): void {
    this._layerGrids.clear();
    this._entityPositions.clear();
  }

  /**
   * Snap coordinates to the center of the cell they fall into.
   * Useful for grid-aligned placement.
   */
  snapToGrid(x: number, y: number, z: number = 0): { x: number; y: number; z: number } {
    const cellX = Math.floor(x / this._cellSize);
    const cellY = Math.floor(y / this._cellSize);
    const cellZ = Math.floor(z / this._cellSize);
    
    return {
      x: cellX * this._cellSize + this._cellSize / 2,
      y: cellY * this._cellSize + this._cellSize / 2,
      z: cellZ * this._cellSize + this._cellSize / 2,
    };
  }

  /**
   * Get an entity walk that iterates through all entities in the projection.
   * Entities are yielded in order of layer (lowest to highest).
   */
  getEntityWalk(
    entityLookup: Map<EntityId, Entity>,
    dirtyFlags?: DirtyFlag
  ): EntityWalk {
    return new LayeredSpatialWalk(this._layerGrids, entityLookup, dirtyFlags);
  }
}

/**
 * Entity walk implementation for LayeredSpatialProjection.
 * Iterates through all entities in layer order (lowest to highest).
 */
class LayeredSpatialWalk implements EntityWalk {
  private _entityIds: EntityId[];
  private _index: number = 0;
  private _entityLookup: Map<EntityId, Entity>;
  private _dirtyFlags?: DirtyFlag;

  constructor(
    layerGrids: Map<WorldLayerClass | null, Map<string, Set<EntityId>>>,
    entityLookup: Map<EntityId, Entity>,
    dirtyFlags?: DirtyFlag
  ) {
    this._entityLookup = entityLookup;
    this._dirtyFlags = dirtyFlags;
    
    // Collect all entity IDs, sorted by layer order
    const sortedLayers = WorldLayerRegistry.getSortedLayers();
    const seen = new Set<EntityId>();
    this._entityIds = [];
    
    // First add entities from registered layers in order
    for (const layer of sortedLayers) {
      const grid = layerGrids.get(layer);
      if (grid) {
        for (const cell of grid.values()) {
          for (const id of cell) {
            if (!seen.has(id)) {
              seen.add(id);
              this._entityIds.push(id);
            }
          }
        }
      }
    }
    
    // Then add entities without a layer
    const noLayerGrid = layerGrids.get(null);
    if (noLayerGrid) {
      for (const cell of noLayerGrid.values()) {
        for (const id of cell) {
          if (!seen.has(id)) {
            seen.add(id);
            this._entityIds.push(id);
          }
        }
      }
    }
  }

  next(): EntityWalkResult {
    while (this._index < this._entityIds.length) {
      const entityId = this._entityIds[this._index++];
      const entity = this._entityLookup.get(entityId);
      
      if (entity) {
        // If dirty flags filter is specified, check it
        if (this._dirtyFlags !== undefined && (entity.dirtyFlags & this._dirtyFlags) === 0) {
          continue;
        }
        return { entity, done: false };
      }
    }
    
    return { entity: null, done: true };
  }

  [Symbol.iterator](): Iterator<EntityWalkResult> {
    return {
      next: () => {
        const result = this.next();
        return {
          value: result,
          done: result.done,
        };
      },
    };
  }
}
