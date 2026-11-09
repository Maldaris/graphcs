/**
 * CompositeRenderSystem
 *
 * CLIENT-side renderer that renders entities with CompositeStructureComponent.
 * Generates sprite draw commands for all sprite layers on the entity,
 * including base layers and dynamically attached layers.
 */

import { Entity } from '../../core/Entity';
import { PositionComponent } from '../../components/Position';
import { RenderCommandFactory } from '../commands/RenderCommand';
import { RenderCommandBuffer } from '../commands/RenderCommandBuffer';
import { EntityLayer } from '../layers';
import { BlendMode, SpriteDirection } from '../types';
import { resolveScopeId } from '../resolveScopeId';
import { SpriteLayerComponent } from '../components/SpriteLayerComponent';
import { CompositeStructureComponent } from '../components/CompositeStructureComponent';
import { IRenderer, RenderPhase } from '../interfaces';
import type { ComponentClass } from '../../core/Component';

/**
 * Renderer for composite entities (players, NPCs, complex objects).
 *
 * This renderer:
 * 1. Finds all SpriteLayerComponent instances on the entity (base body parts)
 * 2. Finds the CompositeStructureComponent to get dynamic attachments
 * 3. Renders all layers with proper offsets and z-ordering
 *
 * The renderer is game-agnostic because it uses polymorphic lookup:
 * - entity.getComponent(CompositeStructureComponent) returns any subclass
 * - entity.getComponentsOfType(SpriteLayerComponent) returns all layer subclasses
 */
export class CompositeRenderSystem implements IRenderer {
  readonly id = 'CompositeRenderSystem';
  readonly phase = RenderPhase.GATHER;
  readonly priority = 10; // After turf rendering
  readonly targetComponents: ComponentClass[] = [CompositeStructureComponent, PositionComponent];

  /**
   * Generate render commands for an entity with composite structure.
   * 
   * Only processes entities that have a CompositeStructureComponent.
   * Simple single-sprite entities (turfs, boxes) should use TurfSpriteRenderSystem.
   */
  gather(entity: Entity, commands: RenderCommandBuffer): void {
    // Only process entities with CompositeStructureComponent (players, NPCs, etc.)
    // This prevents double-rendering of simple turf entities
    const composite = entity.getComponent(CompositeStructureComponent);
    if (!composite) return;

    const position = entity.getComponent(PositionComponent);
    if (!position) return;

    // Get all SpriteLayerComponent instances (body parts, etc.)
    // These are direct components on the entity (legacy pattern)
    const directLayers = entity.getComponentsOfType(SpriteLayerComponent);
    
    // Check if there's anything to render (either direct layers or attached layers)
    const hasDirectLayers = directLayers.length > 0;
    const hasAttachedLayers = composite.hasAttachments();
    
    if (!hasDirectLayers && !hasAttachedLayers) return;

    // Use facing direction from position (updated by movement system)
    const direction: SpriteDirection = position.facing;

    // Render base layers (all SpriteLayerComponents directly on the entity)
    for (const layer of directLayers) {
      // Skip CompositeStructureComponent itself (it's not a renderable layer)
      if (layer instanceof CompositeStructureComponent) continue;
      // Skip disabled layers
      if (!layer.enabled) continue;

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

      const command = RenderCommandFactory.sprite(
        entity.id,
        EntityLayer,
        (position.z ?? 0) + (layer.zOrder ?? 0), // Combine position z with layer z-order
        layer.atlas,
        layer.state,
        layer.frameIndex,
        direction,
        transform,
        layer.blendMode ?? BlendMode.NORMAL,
        layer.opacity ?? 1.0,
        layer.tint,
        resolveScopeId(entity),
      );

      commands.addCommand(command);
    }

    // Render attachment slot layers with their offsets
    for (const [slotName, layers] of composite.getAttachedLayersMap()) {
      const slotMeta = composite.getSlotMetadata(slotName);
      const offset = slotMeta?.defaultOffset ?? { x: 0, y: 0 };
      const slotZOrder = slotMeta?.zOrder ?? 0;

      for (const layer of layers) {
        if (!layer.enabled) continue;

        const transform = {
          translateX: position.x + offset.x + layer.localTransform.translateX,
          translateY: position.y + offset.y + layer.localTransform.translateY,
          scaleX: layer.localTransform.scaleX,
          scaleY: layer.localTransform.scaleY,
          rotation: layer.localTransform.rotation,
          skewX: layer.localTransform.skewX,
          skewY: layer.localTransform.skewY,
          originX: layer.localTransform.originX,
          originY: layer.localTransform.originY,
        };

        // Use position's facing direction for attachments, otherwise use layer's direction
        const layerDirection: SpriteDirection = position.facing ?? layer.direction;

        const command = RenderCommandFactory.sprite(
          entity.id,
          EntityLayer,
          (position.z ?? 0) + slotZOrder, // Combine position z with slot z-order
          layer.atlas,
          layer.state,
          layer.frameIndex,
          layerDirection,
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
}
