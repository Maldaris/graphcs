/**
 * Renderer interface for external renderer packages.
 */

import { Entity } from '../../core/Entity';
import type { RenderCommandBuffer } from '../commands/RenderCommandBuffer';
import type { ComponentClass } from '../../core/Component';

/**
 * Phases of the render pipeline.
 */
export enum RenderPhase {
  /** Collect renderables, build batches */
  GATHER = 0,

  /** Apply multi-layer compositing */
  COMPOSITE = 1,

  /** Effects, masks, post-processing */
  POST_PROCESS = 2,

  /** React/HTML overlays */
  UI = 3,
}

/**
 * Interface that renderers must implement.
 *
 * Renderers are registered with a render subsystem and called
 * during the render loop to generate commands for matching entities.
 *
 * @example
 * ```typescript
 * class SpriteRenderer implements IRenderer {
 *   readonly id = 'sprite-renderer';
 *   readonly phase = RenderPhase.GATHER;
 *   readonly priority = 0;
 *   readonly targetComponents = [SpriteLayerComponent, RenderLayerComponent];
 *
 *   gather(entity: Entity, commands: RenderCommandBuffer): void {
 *     // Generate draw commands for this entity
 *   }
 * }
 * ```
 */
export interface IRenderer {
  /** Unique identifier for this renderer */
  readonly id: string;

  /** Which phase this renderer operates in */
  readonly phase: RenderPhase;

  /** Priority within the phase (lower = runs first) */
  readonly priority: number;

  /** Component classes this renderer handles */
  readonly targetComponents: ComponentClass[];

  /**
   * Called once per frame before entity processing.
   * Use for setup, clearing buffers, etc.
   */
  beginFrame?(commands: RenderCommandBuffer): void;

  /**
   * Generate render commands for an entity.
   * Called for each entity that has the target components and is dirty.
   */
  gather(entity: Entity, commands: RenderCommandBuffer): void;

  /**
   * Called once per frame after all entities processed.
   * Use for cleanup, finalization, etc.
   */
  endFrame?(commands: RenderCommandBuffer): void;
}

