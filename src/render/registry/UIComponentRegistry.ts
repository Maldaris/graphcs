/**
 * Registry for React UI components.
 */

import React from 'react';

import type { Entity } from '../../core/Entity';

/**
 * Type for React component factory.
 * Components receive entity and custom props.
 *
 * Note: Uses a generic function type to avoid React dependency in graphcs core.
 * The actual React.ComponentType can be used when registering components.
 */
export type UIComponentFactory<TProps = unknown> = React.ComponentType<TProps & { entity: Entity }>;

/**
 * Registry for React UI components.
 *
 * React components are registered by ID, not stored in ECS.
 * The UI renderer uses this to look up components for rendering.
 *
 * @example
 * ```typescript
 * // Register a component
 * UIComponentRegistry.register('PlayerNameplate', PlayerNameplate);
 *
 * // Later, in the UI renderer:
 * const Component = UIComponentRegistry.get(command.componentId);
 * if (Component) {
 *   return <Component entity={entity} {...props} />;
 * }
 * ```
 */
export class UIComponentRegistry {
  private static _components = new Map<string, UIComponentFactory<unknown>>();

  /**
   * Register a React component.
   */
  static register<TProps>(id: string, component: UIComponentFactory<TProps>): void {
    this._components.set(id, component as UIComponentFactory<unknown>);
  }

  /**
   * Get a registered component by ID.
   */
  static get<TProps>(id: string): UIComponentFactory<TProps> | undefined {
    return this._components.get(id) as UIComponentFactory<TProps> | undefined;
  }

  /**
   * Check if a component is registered.
   */
  static has(id: string): boolean {
    return this._components.has(id);
  }

  /**
   * Get all registered component IDs.
   */
  static getRegisteredIds(): readonly string[] {
    return [...this._components.keys()];
  }

  /**
   * Unregister a component.
   */
  static unregister(id: string): boolean {
    return this._components.delete(id);
  }

  /**
   * Clear all registered components.
   * Primarily for testing.
   */
  static clear(): void {
    this._components.clear();
  }
}

