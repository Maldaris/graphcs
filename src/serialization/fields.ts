import 'reflect-metadata';

/**
 * Unified metadata key for serializable fields.
 * Used by @Field decorator for components, events, and messages.
 */
export const FIELDS_METADATA_KEY = Symbol('serialization:fields');

/**
 * Serializer interface for custom field serialization
 */
export interface FieldSerializer<T = unknown> {
    serialize(value: T): unknown;
    deserialize(value: unknown): T;
}

/**
 * Options for the @Field decorator
 */
export interface FieldOptions {
    /** Custom serializer for complex types (Map, Set, Date, etc.) */
    serializer?: FieldSerializer;
    /** Skip this field during serialization (useful for computed properties) */
    skip?: boolean;
}

/**
 * Runtime type information captured at decoration time.
 * Used for runtime validation in auto-generated mutators.
 */
export type RuntimeType = 
    | 'string' 
    | 'number' 
    | 'boolean' 
    | 'object'
    | 'array'
    | { enum: readonly unknown[] }   // For enum validation
    | { class: string };             // For class instance validation

/**
 * Metadata stored for each serializable field
 */
export interface FieldMetadata {
    fieldName: string;
    options?: FieldOptions;
    /** Runtime type captured from design:type metadata for validation */
    runtimeType?: RuntimeType;
}

/**
 * Infer RuntimeType from TypeScript's design:type metadata.
 * This is used by @Field decorator to capture type information at decoration time.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function inferRuntimeType(designType: any): RuntimeType | undefined {
    if (!designType) return undefined;
    
    // Handle primitive constructors
    if (designType === String) return 'string';
    if (designType === Number) return 'number';
    if (designType === Boolean) return 'boolean';
    if (designType === Array) return 'array';
    if (designType === Object) return 'object';
    
    // Handle named classes (custom types)
    if (typeof designType === 'function' && designType.name) {
        return { class: designType.name };
    }
    
    return undefined;
}

/**
 * Unified property decorator to mark a field for serialization.
 * Works with @Networked components, @GameEvent events, and @Message messages.
 * 
 * Captures runtime type information from TypeScript's emitDecoratorMetadata
 * for use in auto-generated mutator validation.
 * 
 * @example
 * ```typescript
 * // Simple field - type captured automatically
 * @Field()
 * public x: number;
 * 
 * // Field with custom serializer
 * @Field({ serializer: BuiltInSerializers.Map })
 * public metadata: Map<string, string>;
 * 
 * // Skip field during serialization
 * @Field({ skip: true })
 * public cachedValue: number;
 * ```
 */
export function Field(options?: FieldOptions): PropertyDecorator {
    return function (target: object, propertyKey: string | symbol): void {
        // Get existing field metadata from prototype
        const existingFields: FieldMetadata[] = 
            Reflect.getMetadata(FIELDS_METADATA_KEY, target) || [];
        
        // Capture runtime type from design:type metadata
        const designType = Reflect.getMetadata('design:type', target, propertyKey);
        const runtimeType = inferRuntimeType(designType);
        
        // Add this field's metadata with runtime type
        existingFields.push({
            fieldName: propertyKey as string,
            options,
            runtimeType,
        });
        
        // Store updated metadata on prototype
        Reflect.defineMetadata(FIELDS_METADATA_KEY, existingFields, target);
    };
}

/**
 * Get field metadata for a class prototype
 */
export function getFieldMetadata(target: object): FieldMetadata[] {
    return Reflect.getMetadata(FIELDS_METADATA_KEY, target) || [];
}

/**
 * Built-in serializers for common complex types
 */
export const BuiltInSerializers = {
    Map: {
        serialize(value: Map<unknown, unknown>): unknown {
            return Array.from(value.entries());
        },
        deserialize(value: unknown): Map<unknown, unknown> {
            return new Map(value as Iterable<readonly [unknown, unknown]>);
        },
    } as FieldSerializer<Map<unknown, unknown>>,
    
    Set: {
        serialize(value: Set<unknown>): unknown {
            return Array.from(value);
        },
        deserialize(value: unknown): Set<unknown> {
            return new Set(value as Iterable<unknown>);
        },
    } as FieldSerializer<Set<unknown>>,
    
    Date: {
        serialize(value: Date): unknown {
            return value.toISOString();
        },
        deserialize(value: unknown): Date {
            return new Date(value as string);
        },
    } as FieldSerializer<Date>,
};

