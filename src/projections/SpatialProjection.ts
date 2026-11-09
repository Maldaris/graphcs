import { Entity } from '../core/Entity';
import { BaseComponent } from '../core/Component';
import { DirtyFlag } from '../core/DirtyFlag';
import { EntityId } from '../utils/EntityId';
import { BaseProjection, EntityWalk } from './Projection';
import { SpiralSpatialWalk, Coordinate3D } from './walks/SpatialWalk';

/**
 * Interface that spatial components must satisfy.
 * Any component with x, y (and optionally z) coordinates can be used.
 */
export interface SpatialComponent extends BaseComponent {
  x: number;
  y: number;
  z?: number;
}

/**
 * Type for spatial component class constructors.
 */
export type SpatialComponentClass<T extends SpatialComponent = SpatialComponent> = 
  { name: string; prototype: T };

/**
 * Cell coordinate key format
 */
type CellKey = string;

/**
 * Projection that organizes entities spatially for efficient proximity queries.
 * 
 * This projection is agnostic about the specific component used - it accepts
 * any component class that satisfies the SpatialComponent interface (has x, y, z).
 * 
 * @example
 * ```typescript
 * // Use with any spatial component
 * const spatial = new SpatialProjection(PositionComponent, 50);
 * world.registerProjection(spatial);
 * ```
 */
export class SpatialProjection<T extends SpatialComponent = SpatialComponent> extends BaseProjection {
  /** Map of cell coordinates to entity IDs */
  private _grid: Map<CellKey, Set<EntityId>> = new Map();
  
  /** Map of entity IDs to their current cell coordinates */
  private _entityPositions: Map<EntityId, CellKey> = new Map();
  
  /** Cell size for spatial partitioning */
  private _cellSize: number;
  
  /** The component class to use for spatial lookups */
  private _componentClass: SpatialComponentClass<T>;
  
  /**
   * Create a new spatial projection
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
   * Get a generic entity walk that traverses all entities in the spatial grid
   * For more specific spatial traversals, use the specialized walk factory methods
   */
  getEntityWalk(entityLookup: Map<EntityId, Entity>, dirtyFlags?: DirtyFlag): EntityWalk {
    // Default to spiral walk from origin with unlimited radius
    return this.getSpiralWalk({ x: 0, y: 0, z: 0 }, entityLookup, Infinity, dirtyFlags);
  }

  /**
   * Create a spiral walk starting from a center point
   * @param center The center point to start the spiral from
   * @param entityLookup Map to resolve entity IDs to Entity objects
   * @param maxRadius Maximum radius to traverse (default: Infinity)
   * @param dirtyFlags Optional dirty flags to filter entities
   * @returns A spiral spatial walk
   */
  getSpiralWalk(
    center: Coordinate3D,
    entityLookup: Map<EntityId, Entity>,
    maxRadius: number = Infinity,
    dirtyFlags?: DirtyFlag
  ): SpiralSpatialWalk {
    return new SpiralSpatialWalk(
      center,
      this._grid,
      entityLookup,
      this._cellSize,
      maxRadius,
      dirtyFlags
    );
  }
  
  /**
   * Get the key for a cell based on world coordinates
   * @param x X coordinate
   * @param y Y coordinate
   * @param z Z coordinate (optional)
   * @returns String key for the cell
   */
  private _getCellKey(x: number, y: number, z: number = 0): CellKey {
    // Calculate cell coordinates by dividing positions by cell size
    const cellX = Math.floor(x / this._cellSize);
    const cellY = Math.floor(y / this._cellSize);
    const cellZ = Math.floor(z / this._cellSize);
    
    return `${cellX},${cellY},${cellZ}`;
  }
  
  /**
   * Get all entities in a specific cell
   * @param cellKey The cell key
   * @returns Set of entity IDs in the cell
   */
  private _getEntitiesInCell(cellKey: CellKey): ReadonlySet<EntityId> {
    return this._grid.get(cellKey) || new Set();
  }
  
  /**
   * Get all entities at specific coordinates
   * @param x X coordinate
   * @param y Y coordinate
   * @param z Z coordinate (optional)
   * @returns Set of entity IDs at the coordinates
   */
  getEntitiesAt(x: number, y: number, z: number = 0): ReadonlySet<EntityId> {
    const cellKey = this._getCellKey(x, y, z);
    return this._getEntitiesInCell(cellKey);
  }
  
  /**
   * Get all entities in neighboring cells
   * @param x X coordinate
   * @param y Y coordinate
   * @param z Z coordinate (optional)
   * @param distance Number of cells to check in each direction (default: 1)
   * @returns Set of entity IDs in the region
   */
  getEntitiesInRegion(x: number, y: number, z: number = 0, distance: number = 1): Set<EntityId> {
    const result = new Set<EntityId>();
    const originCellX = Math.floor(x / this._cellSize);
    const originCellY = Math.floor(y / this._cellSize);
    const originCellZ = Math.floor(z / this._cellSize);
    
    // Check all cells in the region
    for (let dx = -distance; dx <= distance; dx++) {
      for (let dy = -distance; dy <= distance; dy++) {
        for (let dz = -distance; dz <= distance; dz++) {
          const cellKey = `${originCellX + dx},${originCellY + dy},${originCellZ + dz}`;
          const cellEntities = this._grid.get(cellKey);
          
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
   * Get entities within a certain radius
   * @param x Center X coordinate
   * @param y Center Y coordinate
   * @param z Center Z coordinate (optional)
   * @param radius The search radius
   * @param entityLookup Map to resolve entity IDs to entities for position lookup
   * @returns Map of entity IDs to their squared distances
   */
  getEntitiesWithinRadius(
    x: number, 
    y: number, 
    z: number = 0, 
    radius: number,
    entityLookup: Map<EntityId, Entity>
  ): Map<EntityId, number> {
    // First, get entities in the region that would contain the radius
    const cellsToCheck = Math.ceil(radius / this._cellSize);
    const candidates = this.getEntitiesInRegion(x, y, z, cellsToCheck);
    
    // Then, filter by actual distance
    const result = new Map<EntityId, number>();
    const radiusSquared = radius * radius;
    
    for (const entityId of candidates) {
      const entity = entityLookup.get(entityId);
      if (!entity) continue;
      
      const spatialComponent = entity.getComponent(this._componentClass);
      if (spatialComponent) {
        const dx = spatialComponent.x - x;
        const dy = spatialComponent.y - y;
        const dz = (spatialComponent.z || 0) - z;
        const distanceSquared = dx * dx + dy * dy + dz * dz;
        
        if (distanceSquared <= radiusSquared) {
          result.set(entityId, distanceSquared);
        }
      }
    }
    
    return result;
  }
  
  /**
   * Update the projection with an entity's current position
   * @param entity The entity to update
   */
  updateEntity(entity: Entity): void {
    const spatialComponent = entity.getComponent(this._componentClass);
    const entityId = entity.id;
    
    // Remove from previous cell if exists
    const previousCell = this._entityPositions.get(entityId);
    if (previousCell) {
      const cellEntities = this._grid.get(previousCell);
      if (cellEntities) {
        cellEntities.delete(entityId);
        if (cellEntities.size === 0) {
          this._grid.delete(previousCell);
        }
      }
      this._entityPositions.delete(entityId);
    }
    
    // Add to new cell if has spatial component
    if (spatialComponent) {
      const { x, y, z = 0 } = spatialComponent;
      const cellKey = this._getCellKey(x, y, z);
      
      if (!this._grid.has(cellKey)) {
        this._grid.set(cellKey, new Set());
      }
      
      this._grid.get(cellKey)!.add(entityId);
      this._entityPositions.set(entityId, cellKey);
    }
  }
  
  /**
   * Remove an entity from the spatial grid
   * @param entityId The ID of the entity to remove
   */
  removeEntity(entityId: EntityId): void {
    const cellKey = this._entityPositions.get(entityId);
    if (cellKey) {
      const cellEntities = this._grid.get(cellKey);
      if (cellEntities) {
        cellEntities.delete(entityId);
        if (cellEntities.size === 0) {
          this._grid.delete(cellKey);
        }
      }
      this._entityPositions.delete(entityId);
    }
  }
  
  /**
   * Clear the entire spatial grid
   */
  clear(): void {
    this._grid.clear();
    this._entityPositions.clear();
  }
}
