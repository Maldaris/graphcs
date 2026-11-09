import { Entity } from '../../core/Entity';
import { EntityId } from '../../utils/EntityId';
import { DirtyFlag } from '../../core/DirtyFlag';
import { EntityWalk, EntityWalkResult } from '../Projection';

/**
 * Coordinate in 3D space
 */
export interface Coordinate3D {
  x: number;
  y: number;
  z?: number;
}

/**
 * Cell coordinate in the spatial grid
 */
export interface CellCoordinate {
  cellX: number;
  cellY: number;
  cellZ: number;
}

/**
 * Base class for spatial entity walks with common functionality
 */
export abstract class BaseSpatialWalk implements EntityWalk {
  protected cellSize: number;
  protected grid: Map<string, Set<EntityId>>;
  protected entityLookup: Map<EntityId, Entity>;
  protected dirtyFlags?: DirtyFlag;

  constructor(
    grid: Map<string, Set<EntityId>>,
    entityLookup: Map<EntityId, Entity>,
    cellSize: number,
    dirtyFlags?: DirtyFlag
  ) {
    this.grid = grid;
    this.entityLookup = entityLookup;
    this.cellSize = cellSize;
    this.dirtyFlags = dirtyFlags;
  }

  /**
   * Convert world coordinates to cell coordinates
   */
  protected worldToCell(x: number, y: number, z: number = 0): CellCoordinate {
    return {
      cellX: Math.floor(x / this.cellSize),
      cellY: Math.floor(y / this.cellSize),
      cellZ: Math.floor(z / this.cellSize)
    };
  }

  /**
   * Convert cell coordinates to cell key
   */
  protected cellToKey(cell: CellCoordinate): string {
    return `${cell.cellX},${cell.cellY},${cell.cellZ}`;
  }

  /**
   * Get entities in a specific cell
   */
  protected getEntitiesInCell(cellKey: string): Set<EntityId> {
    return this.grid.get(cellKey) || new Set();
  }

  /**
   * Check if an entity matches the dirty flag filter
   */
  protected matchesDirtyFlags(entity: Entity): boolean {
    if (this.dirtyFlags === undefined || this.dirtyFlags === DirtyFlag.ALWAYS) {
      return true;
    }
    return entity.isDirty(this.dirtyFlags);
  }

  /**
   * Get the next entity in the spatial walk
   */
  abstract next(): EntityWalkResult;

  /**
   * Make this walk iterable
   */
  [Symbol.iterator](): Iterator<EntityWalkResult> {
    return {
      next: () => {
        const result = this.next();
        return {
          value: result,
          done: result.done
        };
      },
      return: (value?: unknown) => ({ done: true, value }),
      throw: (error: unknown) => {
        throw error;
      }
    };
  }
} 