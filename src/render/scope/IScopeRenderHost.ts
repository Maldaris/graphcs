import type { EntityId } from '../../utils/EntityId';
import type { Transform2D } from '../types';
import type { IRenderBackend } from '../interfaces/IRenderBackend';

/**
 * Narrow interface for scope container hierarchy operations.
 * Backends implement these via IRenderBackend optional methods.
 */
export type IScopeRenderHost = {
  registerScope(scopeId: EntityId, parentScopeId?: EntityId): void;
  removeScope(scopeId: EntityId): void;
  updateScopeTransform?(scopeId: EntityId, transform: Transform2D): void;
};

/**
 * Adapt an IRenderBackend to IScopeRenderHost when scope hierarchy is supported.
 */
export function asScopeRenderHost(backend: IRenderBackend): IScopeRenderHost | null {
  if (typeof backend.registerScope !== 'function') {
    return null;
  }

  return {
    registerScope: (scopeId, parentScopeId) => {
      backend.registerScope!(scopeId, parentScopeId);
    },
    removeScope: (scopeId) => {
      backend.removeScope?.(scopeId);
    },
    updateScopeTransform: backend.updateScopeTransform
      ? (scopeId, transform) => backend.updateScopeTransform!(scopeId, transform)
      : undefined,
  };
}
