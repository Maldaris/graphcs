import { Entity } from '../../core/Entity';
import { EntityId } from '../../utils/EntityId';
import { DirtyFlag } from '../../core/DirtyFlag';
import { EntityWalkResult } from '../Projection';
import { BaseSpatialWalk, Coordinate3D, CellCoordinate } from './BaseSpatialWalk';

/**
 * Spiral spatial walk that traverses outward from a center point in a spiral pattern
 * Optimized for performance with lazy cell generation and no pre-allocation
 */
export class SpiralSpatialWalk extends BaseSpatialWalk {
  private center: CellCoordinate;
  private maxRadius: number;
  private currentRadius: number = 0;
  private currentCellEntities: Iterator<EntityId> | null = null;
  private visitedCells: Set<string> = new Set();
  
  // Current position in the spiral
  private currentCellIndex: number = 0;
  private cellsInCurrentRadius: CellCoordinate[] = [];

  constructor(
    center: Coordinate3D,
    grid: Map<string, Set<EntityId>>,
    entityLookup: Map<EntityId, Entity>,
    cellSize: number,
    maxRadius: number = Infinity,
    dirtyFlags?: DirtyFlag
  ) {
    super(grid, entityLookup, cellSize, dirtyFlags);
    this.center = this.worldToCell(center.x, center.y, center.z || 0);
    this.maxRadius = maxRadius === Infinity ? 50 : maxRadius; // Reduced default limit
    
    // Initialize with center cell
    this.generateCellsForRadius(0);
  }

  /**
   * Generate all cells for a given radius
   */
  private generateCellsForRadius(radius: number): void {
    this.cellsInCurrentRadius = [];
    
    if (radius === 0) {
      // Center cell only
      this.cellsInCurrentRadius.push({ ...this.center });
      return;
    }
    
    // Generate cells in expanding square ring
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        // Only include cells on the perimeter of the current radius
        if (Math.abs(dx) === radius || Math.abs(dy) === radius) {
          this.cellsInCurrentRadius.push({
            cellX: this.center.cellX + dx,
            cellY: this.center.cellY + dy,
            cellZ: this.center.cellZ
          });
        }
      }
    }
  }

  next(): EntityWalkResult {
    // If we have entities in the current cell, return the next one
    if (this.currentCellEntities) {
      const entityResult = this.currentCellEntities.next();
      if (!entityResult.done) {
        const entity = this.entityLookup.get(entityResult.value);
        if (entity && this.matchesDirtyFlags(entity)) {
          return { entity, done: false };
        }
        // Entity doesn't match filters, continue to next entity in cell
        return this.next();
      }
      // No more entities in current cell, move to next cell
      this.currentCellEntities = null;
    }

    // Find the next cell with entities
    while (this.currentRadius <= this.maxRadius) {
      // If we've exhausted cells in current radius, move to next radius
      if (this.currentCellIndex >= this.cellsInCurrentRadius.length) {
        this.currentRadius++;
        if (this.currentRadius > this.maxRadius) {
          break;
        }
        this.generateCellsForRadius(this.currentRadius);
        this.currentCellIndex = 0;
        continue;
      }

      const cell = this.cellsInCurrentRadius[this.currentCellIndex];
      this.currentCellIndex++;
      
      const cellKey = this.cellToKey(cell);
      
      if (!this.visitedCells.has(cellKey)) {
        this.visitedCells.add(cellKey);
        const entities = this.getEntitiesInCell(cellKey);
        if (entities.size > 0) {
          this.currentCellEntities = entities.values();
          return this.next(); // Get first entity from this cell
        }
      }
    }

    // No more cells to visit
    return { entity: null, done: true };
  }

  /**
   * Get the current position in the spiral
   */
  getCurrentPosition(): CellCoordinate {
    if (this.currentCellIndex > 0 && this.currentCellIndex <= this.cellsInCurrentRadius.length) {
      return { ...this.cellsInCurrentRadius[this.currentCellIndex - 1] };
    }
    return { ...this.center };
  }

  /**
   * Get the current radius being traversed
   */
  getCurrentRadius(): number {
    return this.currentRadius;
  }
} 