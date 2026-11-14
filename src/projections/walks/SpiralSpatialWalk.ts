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
    for (;;) {
      const entity = this.nextInCell();
      if (entity) return { entity, done: false };
      if (!this.advanceCell()) return { entity: null, done: true };
    }
  }

  /** The next matching entity in the current cell, or null once the cell is exhausted. */
  private nextInCell(): Entity | null {
    if (!this.currentCellEntities) return null;
    for (let result = this.currentCellEntities.next(); !result.done; result = this.currentCellEntities.next()) {
      const entity = this.entityLookup.get(result.value);
      if (entity && this.matchesDirtyFlags(entity)) return entity;
    }
    this.currentCellEntities = null;
    return null;
  }

  /** Moves to the next unvisited non-empty cell in the spiral; false when none are left. */
  private advanceCell(): boolean {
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
          return true;
        }
      }
    }
    return false;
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