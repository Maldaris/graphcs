import type { RootScopeEntity } from './RootScopeEntity';

/**
 * O(1) access to the root scope without creating circular imports through Entity.
 */
export class RootScopeRegistry {
  private static _instance: RootScopeEntity | null = null;

  static setInstance(instance: RootScopeEntity | null): void {
    RootScopeRegistry._instance = instance;
  }

  static getInstance(): RootScopeEntity {
    if (!RootScopeRegistry._instance) {
      throw new Error('RootScopeEntity has not been initialized');
    }
    return RootScopeRegistry._instance;
  }

  static tryGetInstance(): RootScopeEntity | null {
    return RootScopeRegistry._instance;
  }
}
