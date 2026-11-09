/**
 * Abstraction over rendering backends (WebGL, Canvas2D, etc.).
 */

import type { RenderCommand } from '../commands/RenderCommand';
import type { Transform2D } from '../types';
import type { EntityId } from '../../utils/EntityId';

/**
 * Camera transform applied to all render commands.
 * Used to position and scale the view based on the player's position.
 */
export type CameraTransform = {
  /** X offset in world units (camera center position) */
  offsetX: number;
  
  /** Y offset in world units (camera center position) */
  offsetY: number;
  
  /** Zoom scale (1.0 = normal, 2.0 = 2x zoom in, 0.5 = zoom out) */
  zoom: number;
};

/**
 * Interface for rendering backends.
 *
 * This abstracts the actual rendering implementation (WebGL, Canvas2D, etc.)
 * from the command generation logic.
 *
 * @example
 * ```typescript
 * class WebGLBackend implements IRenderBackend {
 *   execute(command: RenderCommand): void {
 *     switch (command.kind) {
 *       case 'sprite':
 *         this.drawSprite(command);
 *         break;
 *       case 'composite':
 *         this.drawComposite(command);
 *         break;
 *       // ...
 *     }
 *   }
 * }
 * ```
 */
export interface IRenderBackend {
  /**
   * Initialize the backend.
   * Called once when the renderer is set up.
   */
  initialize?(): Promise<void>;

  /**
   * Begin a new frame.
   * Called before any commands are executed.
   */
  beginFrame?(): void;

  /**
   * Execute a render command.
   */
  execute(command: RenderCommand): void;

  /**
   * End the current frame.
   * Called after all commands are executed.
   */
  endFrame?(): void;

  /**
   * Clean up resources.
   */
  dispose?(): void;

  /**
   * Set the camera transform applied to all subsequent commands.
   * The camera transform positions the view in world space and applies zoom.
   * 
   * @param transform The camera transform to apply
   */
  setCameraTransform?(transform: CameraTransform): void;

  /**
   * Get the current camera transform (if the backend tracks it).
   */
  getCameraTransform?(): CameraTransform;

  /**
   * Register a scope container in the render hierarchy.
   */
  registerScope?(scopeId: EntityId, parentScopeId?: EntityId): void;

  /**
   * Remove a scope container from the render hierarchy.
   */
  removeScope?(scopeId: EntityId): void;

  /**
   * Update a scope container's local transform.
   */
  updateScopeTransform?(scopeId: EntityId, transform: Transform2D): void;
}

