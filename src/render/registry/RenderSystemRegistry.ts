/**
 * RenderSystemRegistry
 *
 * Registry for declarative renderer-to-component associations.
 * Components use @RenderedBy decorator to declare which renderer handles them.
 */

import type { ComponentClass } from '../../core/Component';
import type { IRenderer } from '../interfaces/IRenderer';

/**
 * Factory function that creates a renderer instance.
 * Receives the component classes that should be handled by this renderer.
 */
export type RendererFactory = (componentClasses: ComponentClass[]) => IRenderer;

/**
 * Registration entry for a component's renderer association.
 */
type RendererRegistration = {
  rendererClass: Function;
  factory: RendererFactory;
};

/**
 * Internal map of component classes to their renderer registration.
 */
const componentToRenderer = new Map<ComponentClass, RendererRegistration>();

/**
 * Decorator that associates a component class with a renderer.
 * 
 * @param rendererClass - The renderer class (used for grouping components)
 * @param factory - Factory function to create the renderer instance
 * 
 * @example
 * ```typescript
 * @RenderedBy(BasicSpriteRenderSystem, (layers) => new BasicSpriteRenderSystem(layers as SpriteLayerClass[]))
 * export class TurfAppearance extends SpriteLayerComponent { ... }
 * ```
 */
export function RenderedBy(rendererClass: Function, factory: RendererFactory): ClassDecorator {
  return (target) => {
    componentToRenderer.set(target as unknown as ComponentClass, { rendererClass, factory });
    return target;
  };
}

/**
 * Registry for render system associations.
 * 
 * Components decorated with @RenderedBy are automatically registered here.
 * Use createRenderers() to instantiate all unique renderers.
 */
export class RenderSystemRegistry {
  /**
   * Get all component-to-renderer registrations.
   */
  static getComponentRenderers(): ReadonlyMap<ComponentClass, RendererRegistration> {
    return componentToRenderer;
  }

  /**
   * Create all unique renderer instances from registered components.
   * 
   * Groups components by renderer class and invokes factories once per renderer.
   * This ensures each renderer type is instantiated only once with all its
   * associated component classes.
   * 
   * @returns Array of renderer instances
   */
  static createRenderers(): IRenderer[] {
    // Group components by renderer class
    const byRenderer = new Map<Function, ComponentClass[]>();
    for (const [component, { rendererClass }] of componentToRenderer) {
      const existing = byRenderer.get(rendererClass) ?? [];
      existing.push(component);
      byRenderer.set(rendererClass, existing);
    }

    // Create one renderer instance per unique renderer class
    const renderers: IRenderer[] = [];
    for (const [rendererClass, components] of byRenderer) {
      // Get the factory from the first component's registration
      const registration = componentToRenderer.get(components[0]);
      if (registration) {
        renderers.push(registration.factory(components));
      }
    }

    // Sort by phase then priority (same as ReplicatedWorld.registerRenderer)
    renderers.sort((a, b) => {
      if (a.phase !== b.phase) return a.phase - b.phase;
      return a.priority - b.priority;
    });

    return renderers;
  }

  /**
   * Check if a component has a renderer association.
   */
  static hasRenderer(componentClass: ComponentClass): boolean {
    return componentToRenderer.has(componentClass);
  }

  /**
   * Clear all registrations.
   * Primarily for testing.
   */
  static clear(): void {
    componentToRenderer.clear();
  }
}
