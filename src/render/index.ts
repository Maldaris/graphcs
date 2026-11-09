/**
 * GraphCS Rendering Module
 *
 * This module defines the rendering protocol - components, interfaces, and types
 * that describe *what* to render. External packages implement *how* to render.
 */

// Core types
export { BlendMode, SpriteDirection, DEFAULT_TRANSFORM_2D } from './types';
export type { ColorRGBA, PixelRegion, Transform2D } from './types';

// Render layers
export {
  AreaLayer,
  BackgroundLayer,
  EffectsLayer,
  EntityLayer,
  RenderLayer,
  RenderLayerRegistry,
  RENDER_LAYER_KEY,
  SelectionLayer,
  TerrainLayer,
  UIRenderLayer,
  UIScreenLayer,
  UIWorldLayer,
} from './layers';
export type { RenderLayerClass, RenderLayerOptions } from './layers';

// Sprite atlases
export {
  defineState,
  SpriteAtlas,
  SpriteAtlasRegistry,
  SpriteAtlasSerializer,
  SpriteStateSerializer,
  SPRITE_ATLAS_KEY,
} from './atlas';
export type {
  SpriteAtlasClass,
  SpriteAtlasOptions,
  SpriteFrameDef,
  SpriteStateDef,
  SpriteStateRef,
} from './atlas';

// Components
export {
  AnimationStateComponent,
  AppearanceLookupComponent,
  CompositeStructureComponent,
  IconAppearanceComponent,
  RenderLayerComponent,
  RenderTransformComponent,
  SpriteLayerBuilder,
  SpriteLayerComponent,
  UIRenderableComponent,
  UVMappingComponent,
} from './components';
export type {
  IUIRenderable,
  AttachmentSlot,
  PendingTransition,
  SpriteLayerClass,
  UIAnchor,
} from './components';

// Animation
export {
  AnimatableProperty,
  AnimationChannel,
  AnimationClip,
  AnimationSampler,
  FrameTag,
  InterpolationMode,
} from './animation';
export type { FrameTagData, LoopMode } from './animation';

// Interfaces
export { RenderPhase } from './interfaces';
export type { IRenderBackend, IRenderer, CameraTransform } from './interfaces';

// Commands
export {
  // Type guards
  isDrawCompositeCommand,
  isDrawSpriteCommand,
  isDrawUVMappedCommand,
  isRenderUICommand,
  isDrawRectCommand,
  isDrawTextCommand,
  // Factory
  RenderCommandFactory,
  // Buffer
  RenderCommandBuffer,
} from './commands';
export type {
  DrawCompositeCommand,
  DrawSpriteCommand,
  DrawSpriteLayer,
  DrawUVMappedCommand,
  DrawRectCommand,
  DrawTextCommand,
  RenderCommand,
  RenderUICommand,
} from './commands';

// Registry
export { UIComponentRegistry, RenderSystemRegistry, RenderedBy, loadRenderSystems } from './registry';
export type { UIComponentFactory, RendererFactory } from './registry';

// Systems
export { BasicSpriteRenderSystem, CompositeRenderSystem } from './systems';
export { resolveScopeId } from './resolveScopeId';

// Scope hierarchy sync
export { asScopeRenderHost } from './scope/IScopeRenderHost';
export type { IScopeRenderHost } from './scope/IScopeRenderHost';
export { ScopeRenderTreeSync } from './scope/ScopeRenderTreeSync';

