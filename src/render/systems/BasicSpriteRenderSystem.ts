/**
 * BasicSpriteRenderSystem
 *
 * CLIENT-side renderer that renders entities with simple sprite layers.
 * Handles entities that have specified SpriteLayerComponent subclasses
 * but NOT CompositeStructureComponent.
 *
 * Use this for simple single-sprite entities like turfs, boxes, decorations.
 * Complex multi-layer entities (players, NPCs) should use CompositeRenderSystem.
 */

import { Entity } from '../../core/Entity';
import { PositionComponent } from '../../components/Position';
import { RenderCommandFactory } from '../commands/RenderCommand';
import { RenderCommandBuffer } from '../commands/RenderCommandBuffer';
import { TerrainLayer } from '../layers';
import { BlendMode } from '../types';
import { resolveScopeId } from '../resolveScopeId';
import type { SpriteLayerComponent, SpriteLayerClass } from '../components/SpriteLayerComponent';
import { CompositeStructureComponent } from '../components/CompositeStructureComponent';
import { IRenderer, RenderPhase } from '../interfaces';
import type { ComponentClass } from '../../core/Component';

/**
 * Renderer for simple sprite entities.
 *
 * This renderer handles entities that:
 * - Have at least one of the specified SpriteLayerComponent subclasses
 * - Do NOT have a CompositeStructureComponent
 *
 * Entities with CompositeStructureComponent are handled by CompositeRenderSystem,
 * which properly manages layer offsets, attachments, and z-ordering.
 *
 * The consumer specifies which concrete layer classes to render, allowing
 * game-specific layers (TurfAppearance, BoxLayer, etc.) to be processed.
 *
 * @example
 * ```typescript
 * // Register in your render pipeline with specific layer types
 * const renderers = [
 *   new BasicSpriteRenderSystem([TurfAppearance, BoxLayer]),  // Simple sprites
 *   new CompositeRenderSystem(),                               // Complex entities
 * ];
 * ```
 */
export class BasicSpriteRenderSystem implements IRenderer {
  readonly id = 'BasicSpriteRenderSystem';
  readonly phase = RenderPhase.GATHER;
  readonly priority = 0; // Before composite rendering
  readonly targetComponents: ComponentClass[];

  private readonly layerClasses: SpriteLayerClass[];

  /**
   * Create a BasicSpriteRenderSystem for the specified layer types.
   *
   * @param layerClasses - Concrete SpriteLayerComponent subclasses to render
   */
  constructor(layerClasses: SpriteLayerClass[]) {
    this.layerClasses = layerClasses;
    this.targetComponents = [...layerClasses, PositionComponent];
  }

  /**
   * Generate render commands for a simple sprite entity.
   *
   * Skips entities with CompositeStructureComponent - those need
   * the more complex handling in CompositeRenderSystem.
   */
  gather(entity: Entity, commands: RenderCommandBuffer): void {
    // Skip entities with CompositeStructureComponent (handled by CompositeRenderSystem)
    const composite = entity.getComponent(CompositeStructureComponent);
    if (composite) return;

    const position = entity.getComponent(PositionComponent);
    if (!position) return;

    // Collect all layers from the specified layer classes
    const layers: SpriteLayerComponent[] = [];
    for (const layerClass of this.layerClasses) {
      const layer = entity.getComponent(layerClass);
      if (layer) {
        layers.push(layer);
      }
    }

    if (layers.length === 0) return;

    // Render each layer
    for (const layer of layers) {
      // Skip disabled layers
      if (!layer.enabled) continue;

      // Build world transform from position + layer's local transform
      const transform = {
        translateX: position.x + layer.localTransform.translateX,
        translateY: position.y + layer.localTransform.translateY,
        scaleX: layer.localTransform.scaleX,
        scaleY: layer.localTransform.scaleY,
        rotation: layer.localTransform.rotation,
        skewX: layer.localTransform.skewX,
        skewY: layer.localTransform.skewY,
        originX: layer.localTransform.originX,
        originY: layer.localTransform.originY,
      };

      // Create render command
      const command = RenderCommandFactory.sprite(
        entity.id,
        TerrainLayer,
        (position.z ?? 0) + (layer.zOrder ?? 0),
        layer.atlas,
        layer.state,
        layer.frameIndex,
        layer.direction,
        transform,
        layer.blendMode ?? BlendMode.NORMAL,
        layer.opacity ?? 1.0,
        layer.tint,
        resolveScopeId(entity),
      );

      commands.addCommand(command);
    }
  }
}

