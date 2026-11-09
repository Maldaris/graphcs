import { BaseComponent } from '../core/Component';
import { SerializationRegistry } from './registry';
import { BuiltInSerializers } from './fields';
import { SerializedComponent, DeserializedData } from './types';

/**
 * Automatically serialize a component using its registered metadata
 * 
 * @param component The component instance to serialize
 * @returns Serialized component data
 * @throws Error if component type is not registered
 */
export function autoSerializeComponent(component: BaseComponent): SerializedComponent {
    const componentType = component.type;
    const metadata = SerializationRegistry.getComponentMetadata(componentType);
    
    if (!metadata) {
        throw new Error(
            `Component type '${componentType}' is not registered for network serialization. ` +
            `Did you forget to add @Networked() decorator?`
        );
    }
    
    const serialized: SerializedComponent = {
        type: componentType,
    };
    
    // Serialize each registered field
    for (const fieldMeta of metadata.fields) {
        const fieldName = fieldMeta.fieldName;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const fieldValue = (component as any)[fieldName];
        
        // Skip if field is marked to skip
        if (fieldMeta.options?.skip) {
            continue;
        }
        
        // Use custom serializer if provided
        if (fieldMeta.options?.serializer) {
            serialized[fieldName] = fieldMeta.options.serializer.serialize(fieldValue);
        } else {
            // Default serialization (handles primitives and simple objects)
            serialized[fieldName] = serializeValue(fieldValue);
        }
    }
    
    return serialized;
}

/**
 * Automatically deserialize a component using its registered metadata.
 * 
 * Uses the Builder pattern: pre-applies field deserializers, then calls
 * Builder.fromData(deserializedData).build() to construct the component.
 * 
 * @param data Serialized component data
 * @returns Component instance
 * @throws Error if component type is not registered
 */
export function autoDeserializeComponent(data: SerializedComponent): BaseComponent {
    const componentType = data.type;
    const metadata = SerializationRegistry.getComponentMetadata(componentType);
    
    if (!metadata) {
        throw new Error(
            `Component type '${componentType}' is not registered for network serialization. ` +
            `Available types: ${SerializationRegistry.getAllTypes().join(', ')}`
        );
    }
    
    // Pre-apply deserializers to create typed field data (quasi-memcpy)
    const deserializedData: DeserializedData = { type: componentType };
    
    for (const fieldMeta of metadata.fields) {
        const fieldName = fieldMeta.fieldName;
        const serializedValue = data[fieldName];
        
        // Skip if field was marked to skip during serialization
        if (fieldMeta.options?.skip) {
            continue;
        }
        
        // Use custom deserializer if provided
        if (fieldMeta.options?.serializer) {
            deserializedData[fieldName] = fieldMeta.options.serializer.deserialize(serializedValue);
        } else {
            // Default deserialization
            deserializedData[fieldName] = deserializeValue(serializedValue);
        }
    }
    
    // Use Builder.fromData().build() pattern
    try {
        const builder = metadata.builderClass.fromData(deserializedData);
        return builder.build();
    } catch (error) {
        throw new Error(
            `Failed to deserialize component '${componentType}' via Builder: ${error}. ` +
            `Check that ${componentType}.Builder.fromData() handles all @NetworkField() fields.`
        );
    }
}

/**
 * Serialize a value with default logic
 * Handles primitives, arrays, plain objects, and detects common types
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeValue(value: any): any {
    if (value === null || value === undefined) {
        return value;
    }
    
    // Handle common complex types
    if (value instanceof Map) {
        return BuiltInSerializers.Map.serialize(value);
    }
    
    if (value instanceof Set) {
        return BuiltInSerializers.Set.serialize(value);
    }
    
    if (value instanceof Date) {
        return BuiltInSerializers.Date.serialize(value);
    }
    
    // Handle arrays
    if (Array.isArray(value)) {
        return value.map(serializeValue);
    }
    
    // Handle plain objects
    if (typeof value === 'object' && value.constructor === Object) {
        const serialized: Record<string, unknown> = {};
        for (const key in value) {
            if (Object.prototype.hasOwnProperty.call(value, key)) {
                serialized[key] = serializeValue(value[key]);
            }
        }
        return serialized;
    }
    
    // Primitives and other values pass through
    return value;
}

/**
 * Deserialize a value with default logic
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function deserializeValue(value: any): any {
    if (value === null || value === undefined) {
        return value;
    }
    
    // Arrays
    if (Array.isArray(value)) {
        return value.map(deserializeValue);
    }
    
    // Plain objects
    if (typeof value === 'object') {
        const deserialized: Record<string, unknown> = {};
        for (const key in value) {
            if (Object.prototype.hasOwnProperty.call(value, key)) {
                deserialized[key] = deserializeValue(value[key]);
            }
        }
        return deserialized;
    }
    
    // Primitives pass through
    return value;
}

/**
 * Serialize multiple components
 */
export function autoSerializeComponents(components: BaseComponent[]): SerializedComponent[] {
    return components.map(autoSerializeComponent);
}

/**
 * Deserialize multiple components
 */
export function autoDeserializeComponents(data: SerializedComponent[]): BaseComponent[] {
    return data.map(autoDeserializeComponent);
}

/**
 * Check if a component can be auto-serialized
 */
export function canAutoSerialize(component: BaseComponent): boolean {
    return SerializationRegistry.isRegistered(component.type);
}

/**
 * Get serialization info for debugging
 */
export function getSerializationInfo(componentType: string): string {
    const metadata = SerializationRegistry.getComponentMetadata(componentType);
    
    if (!metadata) {
        return `Component type '${componentType}' is not registered`;
    }
    
    const fieldNames = metadata.fields.map(f => f.fieldName).join(', ');
    return `Component '${componentType}' serializes fields: ${fieldNames}`;
}


