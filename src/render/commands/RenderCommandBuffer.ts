/**
 * Layer-based command buffer for efficient render command management.
 */

import { EntityId } from '../../utils/EntityId';
import { RenderLayerClass, RenderLayerRegistry } from '../layers';
import { RenderCommand } from './RenderCommand';

/**
 * Entity assignment tracking for cleanup.
 */
type EntityAssignment = {
  renderLayer: RenderLayerClass;
  zIndex: number;
};

/**
 * Buffer that stores render commands in pre-sorted layer buckets.
 *
 * Commands are organized by render layer class, then by z-index.
 * This eliminates the need for sorting every frame - only dirty
 * entities regenerate their commands.
 *
 * @example
 * ```typescript
 * const buffer = new RenderCommandBuffer();
 *
 * // Set commands for an entity
 * buffer.setEntityCommands(entity.id, [spriteCommand, uiCommand]);
 *
 * // Iterate in render order
 * for (const command of buffer.commands()) {
 *   backend.execute(command);
 * }
 * ```
 */
export class RenderCommandBuffer {
  /**
   * Render layer class → zIndex → commands
   */
  private layers: Map<RenderLayerClass, Map<number, RenderCommand[]>> = new Map();

  /**
   * Track entity → render layer assignments for cleanup
   */
  private entityAssignments: Map<EntityId, EntityAssignment[]> = new Map();

  /**
   * Replace all commands for an entity.
   * Called when entity is dirty (APPEARANCE flag set).
   */
  setEntityCommands(entityId: EntityId, commands: RenderCommand[]): void {
    // Remove old commands from their buckets
    this.clearEntityCommands(entityId);

    const assignments: EntityAssignment[] = [];

    for (const cmd of commands) {
      const { renderLayer, zIndex } = cmd;

      if (!this.layers.has(renderLayer)) {
        this.layers.set(renderLayer, new Map());
      }
      const zMap = this.layers.get(renderLayer)!;

      if (!zMap.has(zIndex)) {
        zMap.set(zIndex, []);
      }
      zMap.get(zIndex)!.push(cmd);

      assignments.push({ renderLayer, zIndex });
    }

    this.entityAssignments.set(entityId, assignments);
  }

  /**
   * Add a single command for an entity without clearing existing commands.
   * Used by render systems to accumulate multiple commands per entity.
   */
  addCommand(command: RenderCommand): void {
    const { entityId, renderLayer, zIndex } = command;

    // Add to layer bucket
    if (!this.layers.has(renderLayer)) {
      this.layers.set(renderLayer, new Map());
    }
    const zMap = this.layers.get(renderLayer)!;

    if (!zMap.has(zIndex)) {
      zMap.set(zIndex, []);
    }
    zMap.get(zIndex)!.push(command);

    // Track assignment for cleanup
    const existing = this.entityAssignments.get(entityId) ?? [];
    existing.push({ renderLayer, zIndex });
    this.entityAssignments.set(entityId, existing);
  }

  /**
   * Remove all commands for an entity.
   */
  clearEntityCommands(entityId: EntityId): void {
    const assignments = this.entityAssignments.get(entityId);
    if (!assignments) return;

    for (const { renderLayer, zIndex } of assignments) {
      const zMap = this.layers.get(renderLayer);
      if (zMap) {
        const bucket = zMap.get(zIndex);
        if (bucket) {
          zMap.set(
            zIndex,
            bucket.filter((cmd) => cmd.entityId !== entityId),
          );
        }
      }
    }

    this.entityAssignments.delete(entityId);
  }

  /**
   * Check if an entity has commands in the buffer.
   */
  hasEntityCommands(entityId: EntityId): boolean {
    return this.entityAssignments.has(entityId);
  }

  /**
   * Get the number of commands for an entity.
   */
  getEntityCommandCount(entityId: EntityId): number {
    return this.entityAssignments.get(entityId)?.length ?? 0;
  }

  /**
   * Iterate all commands in render order.
   * No sorting needed - layers are pre-sorted by registry order.
   */
  *commands(): Generator<RenderCommand> {
    // Iterate layers in registered order (from RenderLayerRegistry)
    for (const layerClass of RenderLayerRegistry.getSortedLayers()) {
      const zMap = this.layers.get(layerClass);
      if (!zMap) continue;

      // Iterate z-indices in sorted order within layer
      const sortedZ = [...zMap.keys()].sort((a, b) => a - b);
      for (const z of sortedZ) {
        yield* zMap.get(z)!;
      }
    }
  }

  /**
   * Get commands for a specific layer.
   */
  *commandsForLayer(layerClass: RenderLayerClass): Generator<RenderCommand> {
    const zMap = this.layers.get(layerClass);
    if (!zMap) return;

    const sortedZ = [...zMap.keys()].sort((a, b) => a - b);
    for (const z of sortedZ) {
      yield* zMap.get(z)!;
    }
  }

  /**
   * Get total command count.
   */
  get commandCount(): number {
    let count = 0;
    for (const zMap of this.layers.values()) {
      for (const commands of zMap.values()) {
        count += commands.length;
      }
    }
    return count;
  }

  /**
   * Get entity count.
   */
  get entityCount(): number {
    return this.entityAssignments.size;
  }

  /**
   * Clear all commands (e.g., on scene change).
   */
  clear(): void {
    this.layers.clear();
    this.entityAssignments.clear();
  }
}

