/**
 * Client-side system for removing entities outside the camera viewport.
 * 
 * This system aggressively cleans up entities that have moved out of the
 * client's view, including the prefetch buffer zone. If an entity moves
 * back into view, the client will request a resync from the server.
 */

import { BaseSystem, Side, SystemSide } from '../../core/System';
import { Entity } from '../../core/Entity';
import { DirtyFlag } from '../../core/DirtyFlag';
import { OperationExecutor } from '../../core/SystemOperation';
import { SystemFrequency } from '../../core/SystemFrequency';
import { ReplicatedWorld } from '../../core/ReplicatedWorld';
import { EntityId } from '../../utils/EntityId';
import { CameraViewportConfig, getVisibilityBounds, isPointInBounds } from './types';

/**
 * Get the effective position of an entity.
 * Traverses up the hierarchy to find the nearest positioned ancestor.
 */
function getEffectivePosition(entity: Entity): { x: number; y: number } | null {
  // Check for PositionComponent (by string name to avoid circular dependency)
  const pos = entity.components.get('PositionComponent') as { x: number; y: number } | undefined;
  if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
    return { x: pos.x, y: pos.y };
  }

  // Traverse up hierarchy to find positioned ancestor
  if (entity.parent) {
    return getEffectivePosition(entity.parent);
  }

  return null;
}

/**
 * Recursively collect all descendant entity IDs (depth-first).
 * Returns children before the entity itself for bottom-up removal.
 */
function collectDescendants(entity: Entity): EntityId[] {
  const result: EntityId[] = [];
  for (const child of entity.children.values()) {
    result.push(...collectDescendants(child));
    result.push(child.id);
  }
  return result;
}

/**
 * Client-side system that removes entities outside the camera viewport.
 * 
 * When the client's main entity moves, this system checks all loaded entities
 * and removes those that are outside the viewport plus buffer zone.
 * 
 * Key features:
 * - Runs every tick to check position changes
 * - Uses outer buffer (bufferSize) for hysteresis
 * - Handles entity hierarchies (removes children when parent is removed)
 * - Can be aggressive since resync handles re-entry gracefully
 * - Requires a reference to the ReplicatedWorld for cleanup operations
 * 
 * @example
 * ```typescript
 * const cleanupSystem = CameraCleanupSystem.Builder.create()
 *   .withWorld(replicatedWorld)
 *   .withConfig({
 *     viewportWidth: 800,
 *     viewportHeight: 600,
 *     bufferSize: 200, // Larger buffer for cleanup (outside prefetch zone)
 *     zoom: 1.0,
 *   })
 *   .build();
 * 
 * replicatedWorld.registerSystem(cleanupSystem);
 * ```
 */
@Side(SystemSide.CLIENT)
export class CameraCleanupSystem extends BaseSystem {
  private _config: CameraViewportConfig;
  private _outerBuffer: number;
  private _world: ReplicatedWorld;
  private _lastMainEntityX = 0;
  private _lastMainEntityY = 0;

  /**
   * @param world Reference to the ReplicatedWorld for cleanup operations
   * @param config Camera viewport configuration
   * @param outerBuffer Additional buffer beyond config.bufferSize for cleanup hysteresis
   */
  constructor(world: ReplicatedWorld, config: CameraViewportConfig, outerBuffer: number = 50) {
    super(
      'CameraCleanupSystem',
      900, // Run late, after other systems
      SystemFrequency.EVERY_TICK,
      DirtyFlag.POSITION, // React to position changes
      [], // No event subscriptions
    );
    this._world = world;
    this._config = config;
    this._outerBuffer = outerBuffer;
  }

  /**
   * Process an entity with POSITION dirty flag.
   * If this is the main entity, trigger cleanup of out-of-bounds entities.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async execute(entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {
    // Only care about the main entity's position changes
    const mainEntityId = this._world.getMainEntityId();
    if (!mainEntityId || entity.id !== mainEntityId) return;

    const mainPos = getEffectivePosition(entity);
    if (!mainPos) return;

    // Check if main entity position has changed significantly (optimization)
    const dx = Math.abs(mainPos.x - this._lastMainEntityX);
    const dy = Math.abs(mainPos.y - this._lastMainEntityY);
    const movementThreshold = this._config.bufferSize / 4;
    
    if (dx < movementThreshold && dy < movementThreshold) {
      return; // Haven't moved enough to warrant cleanup check
    }
    
    this._lastMainEntityX = mainPos.x;
    this._lastMainEntityY = mainPos.y;

    // Calculate cleanup bounds (slightly larger than visibility bounds)
    const cleanupConfig = {
      ...this._config,
      bufferSize: this._config.bufferSize + this._outerBuffer,
    };
    const bounds = getVisibilityBounds(cleanupConfig, mainPos.x, mainPos.y);

    // Collect entities to remove
    const toRemove: Entity[] = [];
    const renderBuffer = this._world.getRenderBuffer();

    for (const checkEntity of this._world.getEntities().values()) {
      // Skip root and main entity
      if (checkEntity === this._world.getRoot()) continue;
      if (checkEntity.id === mainEntityId) continue;
      
      // Skip entities that are direct children of root (global entities)
      // unless they have a position outside bounds
      const entityPos = getEffectivePosition(checkEntity);
      if (!entityPos) continue; // No position means global/UI entity, keep it
      
      // Check if entity is outside cleanup bounds
      if (!isPointInBounds(entityPos.x, entityPos.y, bounds)) {
        // Only remove top-level positioned entities (their children will be cascaded)
        // Don't add if parent is already being removed
        const parentPos = checkEntity.parent ? getEffectivePosition(checkEntity.parent) : null;
        const parentInBounds = parentPos ? isPointInBounds(parentPos.x, parentPos.y, bounds) : true;
        
        if (parentInBounds || !checkEntity.parent) {
          toRemove.push(checkEntity);
        }
      }
    }

    // Remove entities (with cascading to children)
    for (const entityToRemove of toRemove) {
      // Collect all descendants first (depth-first, children before parents)
      const descendants = collectDescendants(entityToRemove);
      
      // Remove children first, then parent (maintains graph consistency)
      for (const childId of descendants) {
        renderBuffer.clearEntityCommands(childId);
        this._world.removeEntity(childId);
      }
      
      // Remove the entity itself
      renderBuffer.clearEntityCommands(entityToRemove.id);
      this._world.removeEntity(entityToRemove.id);
    }
  }

  /**
   * No event handling for this system.
   */
  async handleEvent(): Promise<void> {
    // No-op
  }

  /**
   * Update the camera configuration.
   */
  updateConfig(config: Partial<CameraViewportConfig>): void {
    this._config = { ...this._config, ...config };
  }

  /**
   * Get the current configuration.
   */
  getConfig(): CameraViewportConfig {
    return { ...this._config };
  }
}

/**
 * Builder for CameraCleanupSystem.
 */
export class CameraCleanupSystemBuilder {
  private _world: ReplicatedWorld | null = null;
  private _viewportWidth = 800;
  private _viewportHeight = 600;
  private _bufferSize = 100;
  private _zoom = 1.0;
  private _outerBuffer = 50;

  static create(): CameraCleanupSystemBuilder { return new CameraCleanupSystemBuilder(); }

  withWorld(world: ReplicatedWorld) { this._world = world; return this; }

  withConfig(config: CameraViewportConfig) {
    this._viewportWidth = config.viewportWidth;
    this._viewportHeight = config.viewportHeight;
    this._bufferSize = config.bufferSize;
    this._zoom = config.zoom;
    return this;
  }

  withViewportWidth(width: number) { this._viewportWidth = width; return this; }
  withViewportHeight(height: number) { this._viewportHeight = height; return this; }
  withBufferSize(size: number) { this._bufferSize = size; return this; }
  withZoom(zoom: number) { this._zoom = zoom; return this; }
  withOuterBuffer(buffer: number) { this._outerBuffer = buffer; return this; }

  build(): CameraCleanupSystem {
    if (!this._world) {
      throw new Error('ReplicatedWorld is required for CameraCleanupSystem');
    }
    return new CameraCleanupSystem(this._world, {
      viewportWidth: this._viewportWidth,
      viewportHeight: this._viewportHeight,
      bufferSize: this._bufferSize,
      zoom: this._zoom,
    }, this._outerBuffer);
  }
}
