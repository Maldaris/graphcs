import { DirtyFlag } from './DirtyFlag';
import { immerable } from 'immer';
import { ComponentOwnership, DEFAULT_OWNERSHIP } from './Ownership';

/**
 * Interface for component classes that define their dirty flag and ownership.
 * Generic parameter T allows type-safe component lookups.
 * 
 * @example
 * ```typescript
 * // Type-safe component lookup
 * const pos = entity.getComponent(PositionComponent); // pos is PositionComponent | undefined
 * 
 * // Type-safe index query
 * const ids = componentIndex.getEntitiesWith(PlayerComponent);
 * ```
 */
export interface ComponentClass<T extends BaseComponent = BaseComponent> {
  /** Class name - used for type lookups */
  readonly name: string;
  readonly dirtyFlag?: DirtyFlag;
  readonly ownership?: ComponentOwnership;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  new(...args: any[]): T;
}

/**
 * Base class for components with core functionality.
 * 
 * The component type is automatically derived from the class name.
 * For network serialization, components should use the @Networked() decorator
 * and implement a static Builder class with fromData() method.
 * 
 * Components should define a static `dirtyFlag` property to specify which
 * dirty flag should be set when the component is added/modified:
 * 
 * @example
 * ```typescript
 * class PositionComponent extends BaseComponent {
 *   static readonly dirtyFlag = DirtyFlag.POSITION;
 *   // ...
 * }
 * ```
 * 
 * ## Immer Integration
 * 
 * This class is marked with `[immerable] = true` to enable Immer's `produce()`
 * for immutable state updates. This preserves the prototype chain during cloning.
 * 
 * ### Immer Limitations & Edge Cases
 * 
 * When extending BaseComponent, be aware of these Immer limitations:
 * 
 * 1. **No Circular References**: Immer assumes state is a unidirectional tree.
 *    Components should not contain circular references to other objects.
 * 
 * 2. **Constructor Not Called**: Immer does not invoke constructors when creating
 *    drafts or final states. Avoid initialization logic that must run on every
 *    state update. Use the Builder pattern for construction instead.
 * 
 * 3. **No Map/Set by Default**: Built-in `Map` and `Set` require enabling Immer's
 *    `enableMapSet()` plugin. For network serialization, prefer plain objects/arrays
 *    or use `@NetworkField({ serializer: BuiltInSerializers.Map })`.
 * 
 * 4. **Non-Enumerable Properties**: Getters, setters, and non-enumerable properties
 *    are not preserved by default. Store data in regular enumerable properties.
 * 
 * 5. **No Exotic Objects**: `Date`, `RegExp`, `File`, DOM nodes, and other exotic
 *    objects cannot be part of Immer state. Serialize dates as ISO strings or
 *    timestamps instead.
 * 
 * 6. **Array Custom Properties**: Only numeric indices and `length` are preserved
 *    on arrays. Custom array properties will be lost.
 * 
 * 7. **Draft Equality**: Draft objects are Proxies, so `===` comparison with the
 *    original will fail. Use Immer's `original()` helper if needed.
 * 
 * ### Safe Component Patterns
 * 
 * ```typescript
 * // ✅ Good: Simple data properties
 * class GoodComponent extends BaseComponent {
 *   x: number = 0;
 *   y: number = 0;
 *   tags: string[] = [];
 * }
 * 
 * // ❌ Bad: Constructor-dependent initialization
 * class BadComponent extends BaseComponent {
 *   createdAt: Date;  // Exotic object
 *   constructor() {
 *     super();
 *     this.createdAt = new Date();  // Won't run on Immer updates
 *   }
 * }
 * 
 * // ✅ Good: Use timestamps instead of Date objects
 * class BetterComponent extends BaseComponent {
 *   createdAt: number;  // Unix timestamp
 *   constructor(createdAt: number) {
 *     super();
 *     this.createdAt = createdAt;
 *   }
 * }
 * ```
 */
export class BaseComponent {
  /**
   * Marks this class as compatible with Immer's produce() function.
   * This enables immutable updates while preserving the prototype chain.
   * All subclasses inherit this marker automatically.
   */
  [immerable] = true;
  
  /**
   * The component type, derived from the class name.
   */
  public readonly type: string;
  
  /**
   * The inheritance hierarchy of this component.
   * Includes the component's own type and all parent component types.
   * Used to enable polymorphic component lookup (e.g., finding a PlayerComponent
   * when searching for ClientRefComponent if PlayerComponent extends it).
   */
  public readonly typeHierarchy: string[];
  
  /**
   * Default dirty flag for components that don't specify one.
   * Override this in subclasses to specify the appropriate flag.
   */
  static readonly dirtyFlag: DirtyFlag = DirtyFlag.NONE;
  
  /**
   * Default ownership configuration for components.
   * Override this in subclasses to specify different ownership rules.
   * Can also be overridden per-instance via Entity.setComponentOwnership().
   */
  static readonly ownership: ComponentOwnership = DEFAULT_OWNERSHIP;
  
  /**
   * Create a new component.
   * The type is automatically set to the class name.
   * The type hierarchy is built from the prototype chain.
   */
  constructor() {
    this.type = this.constructor.name;
    this.typeHierarchy = this.buildTypeHierarchy();
  }
  
  /**
   * Build the type hierarchy by walking the prototype chain.
   * Stops at BaseComponent (doesn't include Object or BaseComponent itself
   * since those are implementation details, not semantic component types).
   */
  private buildTypeHierarchy(): string[] {
    const hierarchy: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let current: object = this;
    
    while (current) {
      const proto = Object.getPrototypeOf(current);
      if (!proto || proto.constructor.name === 'Object') {
        break;
      }
      
      const typeName = proto.constructor.name;
      // Include all component types except BaseComponent itself
      if (typeName !== 'BaseComponent') {
        hierarchy.push(typeName);
      }
      
      current = proto;
    }
    
    return hierarchy;
  }
}

/**
 * Type guard to check if an object is a component
 * @param obj The object to check
 * @returns True if the object is a component
 */
export function isComponent(obj: unknown): obj is BaseComponent {
  return !!obj && typeof obj === 'object' && (typeof (obj as { type: string }).type) === 'string';
}

/**
 * Get the dirty flag for a component instance.
 * Reads the static `dirtyFlag` property from the component's class.
 * 
 * @param component The component instance
 * @returns The dirty flag for the component, or DirtyFlag.NONE if not defined
 */
export function getDirtyFlagForComponent(component: BaseComponent): DirtyFlag {
  const constructor = component.constructor as ComponentClass;
  return constructor.dirtyFlag ?? DirtyFlag.NONE;
}
