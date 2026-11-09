/**
 * Render command types.
 * All commands use class references for type safety.
 *
 * Follows the same design pattern as SystemOperation:
 * - Discriminated union with `kind` field
 * - Type guards for runtime type checking
 * - Factory helper for construction
 */

import { EntityId } from '../../utils/EntityId';
import { SpriteAtlasClass, SpriteStateRef } from '../atlas';
import { SpriteLayerClass } from '../components/SpriteLayerComponent';
import { UIAnchor } from '../components/UIRenderableComponent';
import { RenderLayerClass } from '../layers';
import { BlendMode, ColorRGBA, SpriteDirection, Transform2D } from '../types';

// ============================================
// Render Command Types
// ============================================

/**
 * Base fields shared by all render commands.
 */
type RenderCommandBase = {
  /** Entity that generated this command */
  entityId: EntityId;
  /** Scope whose local coordinate space this command is rendered in */
  scopeId?: EntityId;
  /** Render layer for z-ordering */
  renderLayer: RenderLayerClass;
  /** Z-index within the render layer */
  zIndex: number;
};

/**
 * Command to draw a single sprite layer.
 */
export type DrawSpriteCommand = RenderCommandBase & {
  kind: 'sprite';
  atlas: SpriteAtlasClass;
  state: SpriteStateRef;
  frameIndex: number;
  direction: SpriteDirection;
  transform: Transform2D;
  blendMode: BlendMode;
  tint?: ColorRGBA;
  opacity: number;
};

/**
 * Layer data for composite commands.
 */
export type DrawSpriteLayer = {
  layerClass: SpriteLayerClass;
  atlas: SpriteAtlasClass;
  state: SpriteStateRef;
  frameIndex: number;
  direction: SpriteDirection;
  localTransform: Transform2D;
  blendMode: BlendMode;
  tint?: ColorRGBA;
  opacity: number;
};

/**
 * Command to draw a composited multi-layer entity.
 */
export type DrawCompositeCommand = RenderCommandBase & {
  kind: 'composite';
  layers: DrawSpriteLayer[];
  worldTransform: Transform2D;
};

/**
 * Command to draw a UV-mapped sprite (Astortion style).
 */
export type DrawUVMappedCommand = RenderCommandBase & {
  kind: 'uv-mapped';
  uvAtlas: SpriteAtlasClass;
  uvState: SpriteStateRef;
  uvFrameIndex: number;
  uvDirection: SpriteDirection;
  mapAtlas: SpriteAtlasClass;
  lookupAtlas: SpriteAtlasClass;
  transform: Transform2D;
};

/**
 * Command to render a UI element (passed to React layer).
 */
export type RenderUICommand = RenderCommandBase & {
  kind: 'ui';
  componentId: string;
  props: unknown;
  anchor: UIAnchor;
  offset: { x: number; y: number };
};

/**
 * Command to draw a filled rectangle with optional stroke.
 * Used for area overlays, debug visualizations, etc.
 */
export type DrawRectCommand = RenderCommandBase & {
  kind: 'rect';
  /** X position of the rectangle (top-left corner) */
  x: number;
  /** Y position of the rectangle (top-left corner) */
  y: number;
  /** Width of the rectangle */
  width: number;
  /** Height of the rectangle */
  height: number;
  /** Fill color (0xRRGGBB format) */
  fillColor: number;
  /** Fill opacity (0-1) */
  fillAlpha: number;
  /** Stroke color (0xRRGGBB format), undefined for no stroke */
  strokeColor?: number;
  /** Stroke opacity (0-1) */
  strokeAlpha?: number;
  /** Stroke width in pixels */
  strokeWidth?: number;
};

/**
 * Command to draw text.
 * Used for labels, debug info, selection overlays, etc.
 */
export type DrawTextCommand = RenderCommandBase & {
  kind: 'text';
  /** Text content to display */
  text: string;
  /** X position */
  x: number;
  /** Y position */
  y: number;
  /** Font size in pixels */
  fontSize: number;
  /** Text color (0xRRGGBB format) */
  color: number;
  /** Text opacity (0-1) */
  alpha: number;
  /** Horizontal alignment */
  align?: 'left' | 'center' | 'right';
  /** Font family (optional, defaults to sans-serif) */
  fontFamily?: string;
  /** Font weight (optional) */
  fontWeight?: 'normal' | 'bold';
};

/**
 * Union of all render command types.
 */
export type RenderCommand = DrawSpriteCommand | DrawCompositeCommand | DrawUVMappedCommand | RenderUICommand | DrawRectCommand | DrawTextCommand;

// ============================================
// Type Guards
// ============================================

/**
 * Type guard for DrawSpriteCommand.
 */
export function isDrawSpriteCommand(cmd: RenderCommand): cmd is DrawSpriteCommand {
  return cmd.kind === 'sprite';
}

/**
 * Type guard for DrawCompositeCommand.
 */
export function isDrawCompositeCommand(cmd: RenderCommand): cmd is DrawCompositeCommand {
  return cmd.kind === 'composite';
}

/**
 * Type guard for DrawUVMappedCommand.
 */
export function isDrawUVMappedCommand(cmd: RenderCommand): cmd is DrawUVMappedCommand {
  return cmd.kind === 'uv-mapped';
}

/**
 * Type guard for RenderUICommand.
 */
export function isRenderUICommand(cmd: RenderCommand): cmd is RenderUICommand {
  return cmd.kind === 'ui';
}

/**
 * Type guard for DrawRectCommand.
 */
export function isDrawRectCommand(cmd: RenderCommand): cmd is DrawRectCommand {
  return cmd.kind === 'rect';
}

/**
 * Type guard for DrawTextCommand.
 */
export function isDrawTextCommand(cmd: RenderCommand): cmd is DrawTextCommand {
  return cmd.kind === 'text';
}

// ============================================
// Command Factory
// ============================================

/**
 * Factory for creating render commands.
 * Parallel to OperationFactory for SystemOperations.
 */
export class RenderCommandFactory {
  /**
   * Create a sprite draw command.
   */
  static sprite(
    entityId: EntityId,
    renderLayer: RenderLayerClass,
    zIndex: number,
    atlas: SpriteAtlasClass,
    state: SpriteStateRef,
    frameIndex: number,
    direction: SpriteDirection,
    transform: Transform2D,
    blendMode: BlendMode,
    opacity: number,
    tint?: ColorRGBA,
    scopeId?: EntityId,
  ): DrawSpriteCommand {
    return {
      kind: 'sprite',
      entityId,
      scopeId,
      renderLayer,
      zIndex,
      atlas,
      state,
      frameIndex,
      direction,
      transform,
      blendMode,
      tint,
      opacity,
    };
  }

  /**
   * Create a composite draw command.
   */
  static composite(
    entityId: EntityId,
    renderLayer: RenderLayerClass,
    zIndex: number,
    layers: DrawSpriteLayer[],
    worldTransform: Transform2D,
  ): DrawCompositeCommand {
    return {
      kind: 'composite',
      entityId,
      renderLayer,
      zIndex,
      layers,
      worldTransform,
    };
  }

  /**
   * Create a UV-mapped draw command.
   */
  static uvMapped(
    entityId: EntityId,
    renderLayer: RenderLayerClass,
    zIndex: number,
    uvAtlas: SpriteAtlasClass,
    uvState: SpriteStateRef,
    uvFrameIndex: number,
    uvDirection: SpriteDirection,
    mapAtlas: SpriteAtlasClass,
    lookupAtlas: SpriteAtlasClass,
    transform: Transform2D,
  ): DrawUVMappedCommand {
    return {
      kind: 'uv-mapped',
      entityId,
      renderLayer,
      zIndex,
      uvAtlas,
      uvState,
      uvFrameIndex,
      uvDirection,
      mapAtlas,
      lookupAtlas,
      transform,
    };
  }

  /**
   * Create a UI render command.
   */
  static ui(
    entityId: EntityId,
    renderLayer: RenderLayerClass,
    zIndex: number,
    componentId: string,
    props: unknown,
    anchor: UIAnchor,
    offset: { x: number; y: number },
  ): RenderUICommand {
    return {
      kind: 'ui',
      entityId,
      renderLayer,
      zIndex,
      componentId,
      props,
      anchor,
      offset,
    };
  }

  /**
   * Create a sprite layer for composite commands.
   */
  static spriteLayer(
    layerClass: SpriteLayerClass,
    atlas: SpriteAtlasClass,
    state: SpriteStateRef,
    frameIndex: number,
    direction: SpriteDirection,
    localTransform: Transform2D,
    blendMode: BlendMode,
    opacity: number,
    tint?: ColorRGBA,
  ): DrawSpriteLayer {
    return {
      layerClass,
      atlas,
      state,
      frameIndex,
      direction,
      localTransform,
      blendMode,
      tint,
      opacity,
    };
  }

  /**
   * Create a rectangle draw command.
   */
  static rect(
    entityId: EntityId,
    renderLayer: RenderLayerClass,
    zIndex: number,
    x: number,
    y: number,
    width: number,
    height: number,
    fillColor: number,
    fillAlpha: number,
    strokeColor?: number,
    strokeAlpha?: number,
    strokeWidth?: number,
    scopeId?: EntityId,
  ): DrawRectCommand {
    return {
      kind: 'rect',
      entityId,
      scopeId,
      renderLayer,
      zIndex,
      x,
      y,
      width,
      height,
      fillColor,
      fillAlpha,
      strokeColor,
      strokeAlpha,
      strokeWidth,
    };
  }

  /**
   * Create a text draw command.
   */
  static text(
    entityId: EntityId,
    renderLayer: RenderLayerClass,
    zIndex: number,
    text: string,
    x: number,
    y: number,
    fontSize: number,
    color: number,
    alpha: number = 1,
    align: 'left' | 'center' | 'right' = 'left',
    fontFamily?: string,
    fontWeight?: 'normal' | 'bold',
    scopeId?: EntityId,
  ): DrawTextCommand {
    return {
      kind: 'text',
      entityId,
      scopeId,
      renderLayer,
      zIndex,
      text,
      x,
      y,
      fontSize,
      color,
      alpha,
      align,
      fontFamily,
      fontWeight,
    };
  }
}
