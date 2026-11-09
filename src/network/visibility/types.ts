/**
 * Camera visibility system types and events.
 * 
 * This module provides types for camera-based entity visibility filtering
 * and the reactive resync mechanism for self-healing client state.
 */

import { BaseEvent, GameEvent, EventBuilder } from '../../utils/EventTypes';
import { Field } from '../../serialization/fields';
import { EntityId } from '../../utils/EntityId';

// ============================================
// Camera Configuration Types
// ============================================

/**
 * Configuration for camera-based visibility filtering.
 * 
 * Defines the viewport dimensions and zoom level that determine
 * which entities are visible to each client.
 * 
 * @example
 * ```typescript
 * const config: CameraViewportConfig = {
 *   viewportWidth: 800,   // 800 world units wide
 *   viewportHeight: 600,  // 600 world units tall
 *   bufferSize: 100,      // 100 unit prefetch buffer
 *   zoom: 1.0,            // Default zoom
 * };
 * ```
 */
export type CameraViewportConfig = {
  /** Base viewport width in world units */
  viewportWidth: number;
  
  /** Base viewport height in world units */
  viewportHeight: number;
  
  /** 
   * Prefetch buffer in world units.
   * Entities within this buffer zone outside the viewport are still
   * sent to the client for smooth scrolling.
   */
  bufferSize: number;
  
  /**
   * Zoom level (1.0 = default, 2.0 = 2x zoom in, 0.5 = zoom out).
   * 
   * Affects both:
   * - Server: Effective bounding box size (effectiveWidth = viewportWidth / zoom)
   * - Client: Render transform scale
   */
  zoom: number;
};

/**
 * Calculate the effective viewport dimensions based on zoom.
 * 
 * When zoomed IN (zoom > 1): smaller bounding box, see less world
 * When zoomed OUT (zoom < 1): larger bounding box, see more world
 */
export function getEffectiveViewport(config: CameraViewportConfig): { width: number; height: number } {
  return {
    width: config.viewportWidth / config.zoom,
    height: config.viewportHeight / config.zoom,
  };
}

/**
 * Calculate the total visibility bounds including buffer.
 */
export function getVisibilityBounds(
  config: CameraViewportConfig,
  centerX: number,
  centerY: number
): { minX: number; minY: number; maxX: number; maxY: number } {
  const { width, height } = getEffectiveViewport(config);
  const halfWidth = width / 2 + config.bufferSize;
  const halfHeight = height / 2 + config.bufferSize;
  
  return {
    minX: centerX - halfWidth,
    minY: centerY - halfHeight,
    maxX: centerX + halfWidth,
    maxY: centerY + halfHeight,
  };
}

/**
 * Check if a point is within the visibility bounds.
 */
export function isPointInBounds(
  x: number,
  y: number,
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
): boolean {
  return x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
}

// ============================================
// Camera Transform Types
// ============================================

/**
 * Camera transform applied to all render commands.
 * Used by IRenderBackend to position and scale the view.
 */
export type CameraTransform = {
  /** X offset in world units (camera position) */
  offsetX: number;
  
  /** Y offset in world units (camera position) */
  offsetY: number;
  
  /** Zoom scale (1.0 = normal, 2.0 = 2x zoom in) */
  zoom: number;
};

// ============================================
// Resync Callback Type
// ============================================

/**
 * Callback type for requesting entity resync.
 * Called when client receives an update for an unknown entity.
 * Returns a Promise but should be called fire-and-forget (not awaited).
 */
export type ResyncCallback = (entityId: EntityId) => Promise<void>;

// ============================================
// Events
// ============================================

/**
 * Event sent from client to server requesting full entity state.
 * 
 * This event is triggered when the client receives a component update
 * for an entity it doesn't have (e.g., after cleanup or network issues).
 * The server responds with a full create_entity operation.
 * 
 * @networkable - Can be sent over the network
 * @immediate - Dispatched inline, not queued
 */
@GameEvent({ immediate: true, networkable: true })
export class EntityResyncRequestEvent extends BaseEvent {
  @Field() readonly entityId: EntityId;

  constructor(entityId: EntityId, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.entityId = entityId;
  }

  static Builder = class implements EventBuilder<EntityResyncRequestEvent> {
    _entityId: EntityId = '';
    _sourceEntityId?: string;

    static create() { return new this(); }
    
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withEntityId(data.entityId as EntityId)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withEntityId(id: EntityId) { this._entityId = id; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new EntityResyncRequestEvent(this._entityId, this._sourceEntityId); }
  };
}
