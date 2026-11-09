import 'reflect-metadata';
import { BaseComponent, ComponentClass } from '../core/Component';
import { ComponentOwnership } from '../core/Ownership';
import { DirtyFlag } from '../core/DirtyFlag';
import { AutoserdesBuilderClass, MutatorFunction, MutatorMetadata, MutatorResult, SerializablePrimitive } from './types';
import { 
    Field, 
    FIELDS_METADATA_KEY,
    BuiltInSerializers,
    inferRuntimeType,
} from './fields';
import type { 
    FieldMetadata, 
    FieldOptions, 
    FieldSerializer, 
    RuntimeType,
} from './fields';

// Re-export unified field types for backwards compatibility
export { Field, BuiltInSerializers, inferRuntimeType };
export type { FieldMetadata, FieldOptions, FieldSerializer, RuntimeType };

/**
 * Metadata keys for reflection
 */
const NETWORKED_METADATA_KEY = Symbol('networked');
const NETWORK_MUTATORS_METADATA_KEY = Symbol('networkMutators');

/**
 * Options for the @Networked decorator
 */
export interface NetworkedOptions {
    /** 
     * Ownership configuration for this component class.
     * Defines who can read/write the component.
     * If provided, sets the static `ownership` property on the class.
     */
    ownership?: ComponentOwnership;
}

/**
 * Alias for FieldOptions - kept for API compatibility
 */
export type NetworkFieldOptions = FieldOptions;

/**
 * Component metadata stored in the registry
 */
export interface ComponentMetadata {
    type: string;
    /** The component class itself (for accessing static properties like dirtyFlag) */
    componentClass: ComponentClass;
    builderClass: AutoserdesBuilderClass<BaseComponent>;
    fields: FieldMetadata[];
    /** Map of mutator name to mutator metadata */
    mutators: Map<string, MutatorMetadata>;
}

/**
 * Global registry for networked components
 */
export class SerializationRegistry {
    private static componentsByType = new Map<string, ComponentMetadata>();
    
    /**
     * Register a component class for network serialization
     */
    static registerComponent(
        type: string,
        componentClass: ComponentClass,
        builderClass: AutoserdesBuilderClass<BaseComponent>, 
        fields: FieldMetadata[],
        mutators: Map<string, MutatorMetadata> = new Map()
    ): void {
        this.componentsByType.set(type, {
            type,
            componentClass,
            builderClass,
            fields,
            mutators,
        });
    }
    
    /**
     * Get the dirty flag for a component type.
     * Returns the component's static dirtyFlag, or DirtyFlag.METADATA as fallback.
     */
    static getDirtyFlag(componentType: string): DirtyFlag {
        const metadata = this.componentsByType.get(componentType);
        return metadata?.componentClass.dirtyFlag ?? DirtyFlag.METADATA;
    }
    
    /**
     * Register a mutator for an existing component type.
     * Called by @Mutator decorator.
     */
    static registerMutator(
        componentType: string,
        mutatorName: string,
        mutatorFn: MutatorFunction
    ): void {
        const metadata = this.componentsByType.get(componentType);
        if (metadata) {
            metadata.mutators.set(mutatorName, { name: mutatorName, fn: mutatorFn });
        } else {
            // Component not yet registered - store for later registration
            // This handles decorator execution order issues
            if (!this._pendingMutators.has(componentType)) {
                this._pendingMutators.set(componentType, new Map());
            }
            this._pendingMutators.get(componentType)!.set(mutatorName, { name: mutatorName, fn: mutatorFn });
        }
    }
    
    /**
     * Get a mutator function by component type and mutator name.
     * 
     * Lookup order:
     * 1. Explicit mutators registered via @Mutator decorator
     * 2. Auto-generated setters for @Field properties (set<FieldName> pattern)
     * 
     * @param componentType Component class name (e.g., 'PositionComponent')
     * @param mutatorName Mutator method name (e.g., 'setPosition' or 'setX')
     * @returns The mutator function, or null if not found
     */
    static getMutator(componentType: string, mutatorName: string): MutatorFunction | null {
        const metadata = this.componentsByType.get(componentType);
        if (!metadata) return null;
        
        // Check explicit mutators first
        const explicit = metadata.mutators.get(mutatorName);
        if (explicit) return explicit.fn;
        
        // Check for auto-generated setter pattern: set<FieldName>
        if (mutatorName.startsWith('set') && mutatorName.length > 3) {
            const fieldName = mutatorName.charAt(3).toLowerCase() + mutatorName.slice(4);
            const field = metadata.fields.find(f => f.fieldName === fieldName);
            
            if (field) {
                return this.createAutoSetter(field);
            }
        }
        
        return null;
    }
    
    /**
     * Create an auto-generated setter mutator for a field.
     * Includes runtime type validation based on FieldMetadata.runtimeType.
     */
    private static createAutoSetter(field: FieldMetadata): MutatorFunction {
        return (draft: BaseComponent, value: SerializablePrimitive): MutatorResult => {
            // Runtime type validation
            const validationError = this.validateType(value, field.runtimeType);
            if (validationError) {
                return { success: false, reason: validationError };
            }
            
            (draft as unknown as Record<string, unknown>)[field.fieldName] = value;
            return { success: true };
        };
    }
    
    /**
     * Validate a value against a RuntimeType.
     * Returns an error message if validation fails, null if valid.
     */
    private static validateType(value: unknown, expectedType: RuntimeType | undefined): string | null {
        if (!expectedType) return null; // No type info, allow anything
        
        switch (expectedType) {
            case 'string':
                return typeof value === 'string' ? null : `Expected string, got ${typeof value}`;
            case 'number':
                return typeof value === 'number' ? null : `Expected number, got ${typeof value}`;
            case 'boolean':
                return typeof value === 'boolean' ? null : `Expected boolean, got ${typeof value}`;
            case 'array':
                return Array.isArray(value) ? null : `Expected array, got ${typeof value}`;
            case 'object':
                return (typeof value === 'object' && value !== null && !Array.isArray(value)) 
                    ? null 
                    : `Expected object, got ${Array.isArray(value) ? 'array' : typeof value}`;
            default:
                // Handle object types (enum, class)
                if (typeof expectedType === 'object' && 'enum' in expectedType) {
                    return expectedType.enum.includes(value) 
                        ? null 
                        : `Expected one of [${expectedType.enum.join(', ')}], got ${String(value)}`;
                }
                if (typeof expectedType === 'object' && 'class' in expectedType) {
                    // For class types, we can't do instance checking on serialized data
                    // Just check it's an object (the structure is assumed to match)
                    return (typeof value === 'object' && value !== null) 
                        ? null 
                        : `Expected ${expectedType.class}, got ${typeof value}`;
                }
                return null; // Unknown type, allow
        }
    }
    
    /** Pending mutators for components not yet registered */
    private static _pendingMutators = new Map<string, Map<string, MutatorMetadata>>();
    
    /**
     * Apply any pending mutators after component registration.
     * Called internally by registerComponent.
     */
    private static applyPendingMutators(type: string): void {
        const pending = this._pendingMutators.get(type);
        if (pending) {
            const metadata = this.componentsByType.get(type);
            if (metadata) {
                for (const [name, mutator] of pending) {
                    metadata.mutators.set(name, mutator);
                }
            }
            this._pendingMutators.delete(type);
        }
    }
    
    /**
     * Get metadata for a component type
     */
    static getComponentMetadata(type: string): ComponentMetadata | undefined {
        return this.componentsByType.get(type);
    }
    
    /**
     * Check if a component type is registered
     */
    static isRegistered(type: string): boolean {
        return this.componentsByType.has(type);
    }
    
    /**
     * Get all registered component types
     */
    static getAllTypes(): string[] {
        return Array.from(this.componentsByType.keys());
    }
    
    /**
     * Clear the registry (useful for testing)
     */
    static clear(): void {
        this.componentsByType.clear();
        this._pendingMutators.clear();
    }
}

/**
 * Class decorator to mark a component as network-serializable.
 * 
 * The component type is derived from the class name (target.name).
 * The component MUST have a static Builder class with a static fromData() method.
 * 
 * @param options Optional configuration including ownership settings
 * 
 * @example
 * ```typescript
 * @Networked()
 * export class PositionComponent extends BaseComponent {
 *     @NetworkField() public readonly x: number;
 *     @NetworkField() public readonly y: number;
 *     
 *     private constructor(x: number, y: number) {
 *         super();
 *         this.x = x;
 *         this.y = y;
 *     }
 *     
 *     static Builder = class implements AutoserdesBuilder<PositionComponent> {
 *         private _x = 0;
 *         private _y = 0;
 *         
 *         static fromData(data: { x: number; y: number }) {
 *             return new this().withX(data.x).withY(data.y);
 *         }
 *         
 *         withX(x: number) { this._x = x; return this; }
 *         withY(y: number) { this._y = y; return this; }
 *         build() { return new PositionComponent(this._x, this._y); }
 *     };
 * }
 * 
 * // With ownership configuration
 * @Networked({ ownership: OwnershipPresets.CLIENT_AUTHORITATIVE })
 * export class PlayerInputComponent extends BaseComponent { ... }
 * ```
 */
export function Networked(options?: NetworkedOptions): ClassDecorator {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
    return function <T extends Function>(target: T): T {
        // Mark the class as networked
        Reflect.defineMetadata(NETWORKED_METADATA_KEY, true, target);
        
        // Derive component type from class name
        const componentType = target.name;
        
        if (!componentType) {
            throw new Error(`@Networked() decorator requires a named class`);
        }
        
        // Validate Builder class exists
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const builderClass = (target as any).Builder;
        if (!builderClass) {
            throw new Error(
                `@Networked component ${componentType} must have a static Builder class. ` +
                `Example: static Builder = class implements AutoserdesBuilder<${componentType}> { ... }`
            );
        }
        
        // Validate Builder.create exists
        if (typeof builderClass.create !== 'function') {
            throw new Error(
                `${componentType}.Builder must have a static create() method. ` +
                `Example: static create() { return new this(); }`
            );
        }
        
        // Validate Builder.fromData exists
        if (typeof builderClass.fromData !== 'function') {
            throw new Error(
                `${componentType}.Builder must have a static fromData(data) method. ` +
                `Example: static fromData(data: DeserializedData) { return this.create().with...(data.field); }`
            );
        }
        
        // Apply ownership if specified in options
        if (options?.ownership) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (target as any).ownership = options.ownership;
        }
        
        // Get field metadata (uses unified FIELDS_METADATA_KEY from @Field decorator)
        // Walk the prototype chain to collect fields from parent classes
        // Use getOwnMetadata to only get metadata defined directly on each prototype level
        const fields: FieldMetadata[] = [];
        const seenFieldNames = new Set<string>();
        let proto = target.prototype;
        while (proto && proto !== Object.prototype) {
            const protoFields: FieldMetadata[] = Reflect.getOwnMetadata(FIELDS_METADATA_KEY, proto) || [];
            // Add fields we haven't seen yet (child class fields take precedence)
            for (const field of protoFields) {
                if (!seenFieldNames.has(field.fieldName)) {
                    seenFieldNames.add(field.fieldName);
                    fields.push(field);
                }
            }
            proto = Object.getPrototypeOf(proto);
        }
        
        
        // Get mutator metadata (may have been registered before @Networked ran)
        const mutators: Map<string, MutatorMetadata> = Reflect.getMetadata(NETWORK_MUTATORS_METADATA_KEY, target) || new Map();
        
        // Register the component with its builder and mutators
        // Cast target to ComponentClass since we know it extends BaseComponent
        SerializationRegistry.registerComponent(componentType, target as unknown as ComponentClass, builderClass, fields, mutators);
        
        // Apply any pending mutators that were registered before this component
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (SerializationRegistry as any).applyPendingMutators(componentType);
        
        return target;
    };
}

/**
 * Alias for @Field decorator - use @Field instead.
 * Kept for existing code that uses @NetworkField.
 * 
 * @example
 * ```typescript
 * // Prefer this:
 * @Field()
 * public x: number;
 * 
 * // This still works:
 * @NetworkField()
 * public x: number;
 * ```
 */
export const NetworkField = Field;

/**
 * Check if a component class is marked as networked
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isNetworked(target: any): boolean {
    return Reflect.getMetadata(NETWORKED_METADATA_KEY, target) === true;
}

/**
 * Get network fields for a component class
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getNetworkFields(target: any): FieldMetadata[] {
    return Reflect.getMetadata(FIELDS_METADATA_KEY, target.prototype) || [];
}

/**
 * Method decorator to mark a static method as a mutator.
 * 
 * Mutators are static methods that:
 * - Receive a draft of the component (for Immer mutation) as the first argument
 * - Can receive additional SerializablePrimitive arguments for the mutation
 * - Return a MutatorResult indicating success or failure
 * 
 * All mutators are inherently serializable - they can be invoked across worker
 * threads or network boundaries by reference (componentType + mutatorName).
 * 
 * @example
 * ```typescript
 * @Networked()
 * export class VelocityComponent extends BaseComponent {
 *     @NetworkField() vx: number = 0;
 *     @NetworkField() vy: number = 0;
 *     
 *     @Mutator()
 *     static setVelocity(draft: VelocityComponent, vx: number, vy: number): MutatorResult {
 *         const maxSpeed = 100;
 *         if (Math.abs(vx) > maxSpeed || Math.abs(vy) > maxSpeed) {
 *             return { success: false, reason: 'velocity exceeds max speed' };
 *         }
 *         draft.vx = vx;
 *         draft.vy = vy;
 *         return { success: true };
 *     }
 *     
 *     @Mutator()
 *     static stop(draft: VelocityComponent): MutatorResult {
 *         draft.vx = 0;
 *         draft.vy = 0;
 *         return { success: true };
 *     }
 * }
 * ```
 */
export function Mutator(): MethodDecorator {
    return function (
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        target: any,
        propertyKey: string | symbol,
        descriptor: PropertyDescriptor
    ): PropertyDescriptor {
        const methodName = propertyKey as string;
        const method = descriptor.value as MutatorFunction;
        
        if (typeof method !== 'function') {
            throw new Error(`@Mutator() can only be applied to methods`);
        }
        
        // Get the constructor (class) that this static method belongs to
        const componentClass = target;
        const componentType = componentClass.name;
        
        if (!componentType) {
            throw new Error(`@Mutator() requires a named class`);
        }
        
        // Get or create mutator metadata map on the class
        let mutators: Map<string, MutatorMetadata> = Reflect.getMetadata(NETWORK_MUTATORS_METADATA_KEY, componentClass);
        if (!mutators) {
            mutators = new Map();
            Reflect.defineMetadata(NETWORK_MUTATORS_METADATA_KEY, mutators, componentClass);
        }
        
        // Store the mutator metadata
        const mutatorMeta: MutatorMetadata = {
            name: methodName,
            fn: method,
        };
        mutators.set(methodName, mutatorMeta);
        
        // Also register with SerializationRegistry (handles case where @Mutator runs after @Networked)
        SerializationRegistry.registerMutator(componentType, methodName, method);
        
        return descriptor;
    };
}

/**
 * Method decorator to mark a static method as a network mutator.
 * 
 * @deprecated Use @Mutator() instead. All mutators are inherently serializable.
 */
export function NetworkMutator(): MethodDecorator {
    return Mutator();
}

/**
 * Get network mutators for a component class
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getNetworkMutators(target: any): Map<string, MutatorMetadata> {
    return Reflect.getMetadata(NETWORK_MUTATORS_METADATA_KEY, target) || new Map();
}

/**
 * Symbol that can be added to component classes to mark them as networkable
 * Similar to Immer's [immerable] symbol
 */
export const networkable = Symbol.for('networkable');


