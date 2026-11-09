/**
 * Camera visibility system for network entity filtering.
 * 
 * This module provides:
 * - Camera viewport configuration and bounds calculation
 * - Spatial visibility filtering for server-side entity filtering
 * - EntityResyncRequestEvent for client-side recovery
 * - CameraCleanupSystem for client-side entity disposal
 */

export {
  // Types
  type CameraViewportConfig,
  type CameraTransform,
  type ResyncCallback,
  
  // Utility functions
  getEffectiveViewport,
  getVisibilityBounds,
  isPointInBounds,
  
  // Events
  EntityResyncRequestEvent,
} from './types';

export {
  type VisibilityFilter,
  SpatialVisibilityFilter,
} from './SpatialVisibilityFilter';

export { CameraCleanupSystem, CameraCleanupSystemBuilder } from './CameraCleanupSystem';
