import { Entity } from '../core/Entity';
import { EntityType } from '../core/EntityType';
import { EntityTypeRegistry } from '../core/EntityTypeRegistry';
import { EntityFactory, EntityInstanceBuilder } from '../core/EntityFactory';
import { BaseComponent, ComponentClass } from '../core/Component';
import { autoSerializeComponent, autoDeserializeComponent } from '../serialization/autoserdes';
import { SerializedComponent } from '../serialization/types';
import { SerializationRegistry } from '../serialization/registry';

/**
 * Serialized representation of an entity instance.
 * Stores only the EntityType name and component overrides (differences from defaults).
 */
export type SerializedEntityInstance = {
    /** Entity unique identifier */
    id: string;
    /** Name of the EntityType this entity was created from */
    entityType: string;
    /** Parent entity ID (for hierarchy preservation) */
    parentId?: string;
    /** Components that differ from EntityType defaults */
    overrides: SerializedComponent[];
};

/**
 * Serialize an entity instance to a storage-friendly format.
 * 
 * Only serializes components that:
 * - Have inherit: false in the EntityType (must be overridden)
 * - Differ from the EntityType defaults
 * 
 * @param entity - The entity to serialize
 * @param entityType - The EntityType this entity was created from
 * @returns Serialized entity data
 * 
 * @example
 * ```typescript
 * const entityType = EntityTypeRegistry.get('Player')!;
 * const serialized = serializeEntityInstance(playerEntity, entityType);
 * // { id: 'p-1', entityType: 'Player', overrides: [...] }
 * ```
 */
export function serializeEntityInstance(
    entity: Entity,
    entityType: EntityType
): SerializedEntityInstance {
    const overrides: SerializedComponent[] = [];
    
    for (const componentDef of entityType.components) {
        const component = entity.getComponent(componentDef.componentClass);
        if (!component) continue;
        
        // Check if the component is registered for serialization
        if (!SerializationRegistry.isRegistered(component.type)) {
            console.warn(
                `Component '${component.type}' is not registered for serialization. ` +
                `Add @Networked() decorator to include it in persistence.`
            );
            continue;
        }
        
        // Always serialize if inherit is false (required override)
        // Otherwise, serialize if the component differs from defaults
        if (!componentDef.inherit || componentDiffersFromDefaults(component, componentDef)) {
            overrides.push(autoSerializeComponent(component));
        }
    }
    
    return {
        id: entity.id,
        entityType: entityType.typeName,
        parentId: entity.parent?.id,
        overrides,
    };
}

/**
 * Deserialize an entity instance from stored data.
 * 
 * Uses EntityFactory to create the entity with the stored overrides.
 * 
 * @param data - Serialized entity data
 * @returns Reconstructed Entity instance
 * 
 * @example
 * ```typescript
 * const entity = deserializeEntityInstance({
 *     id: 'p-1',
 *     entityType: 'Player',
 *     overrides: [{ type: 'PositionComponent', x: 100, y: 200 }]
 * });
 * ```
 */
export function deserializeEntityInstance(data: SerializedEntityInstance): Entity {
    const entityType = EntityTypeRegistry.resolveByName(data.entityType);
    if (!entityType) {
        throw new Error(
            `EntityType '${data.entityType}' not found. ` +
            `Make sure it's registered before loading entities.`
        );
    }
    
    // Build a map of overrides by component type
    const overridesByType = new Map<string, SerializedComponent>();
    for (const override of data.overrides) {
        overridesByType.set(override.type, override);
    }
    
    return EntityFactory.create(entityType, (builder: EntityInstanceBuilder) => {
        builder.withId(data.id);
        
        // Apply each override
        for (const componentDef of entityType.components) {
            const componentType = componentDef.componentClass.name;
            const overrideData = overridesByType.get(componentType);
            
            if (overrideData) {
                // Create the component from the serialized data, merged with defaults
                applyOverrideFromData(builder, componentDef.componentClass, componentDef, overrideData);
            }
        }
        
        return builder;
    });
}

/**
 * Deserialize multiple entities from stored data.
 * 
 * Sorts entities by their EntityType's loadOrder before deserializing.
 * 
 * @param data - Array of serialized entity data
 * @returns Array of reconstructed Entity instances
 */
export function deserializeEntities(data: SerializedEntityInstance[]): Entity[] {
    // Sort by EntityType loadOrder
    const sorted = [...data].sort((a, b) => {
        const typeA = EntityTypeRegistry.resolveByName(a.entityType);
        const typeB = EntityTypeRegistry.resolveByName(b.entityType);
        return (typeA?.loadOrder ?? 99) - (typeB?.loadOrder ?? 99);
    });
    
    return sorted.map(deserializeEntityInstance);
}

/**
 * Serialize multiple entities.
 * 
 * @param entities - Entities to serialize
 * @returns Array of serialized entity data
 */
export function serializeEntities(entities: Entity[]): SerializedEntityInstance[] {
    const results: SerializedEntityInstance[] = [];
    
    for (const entity of entities) {
        const entityType = EntityTypeRegistry.getForEntity(entity);
        if (!entityType) {
            console.warn(
                `Could not find EntityType for entity '${entity.id}'. ` +
                `Skipping serialization.`
            );
            continue;
        }
        
        results.push(serializeEntityInstance(entity, entityType));
    }
    
    return results;
}

/**
 * Apply an override to the builder from serialized data.
 */
function applyOverrideFromData(
    builder: EntityInstanceBuilder,
    componentClass: ComponentClass,
    componentDef: { defaults: (builder: unknown) => unknown },
    overrideData: SerializedComponent
): void {
    // Get the component's Builder class (for creating defaults)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const builderClass = (componentClass as any).Builder;
    if (!builderClass?.create) {
        throw new Error(
            `Component '${componentClass.name}' does not have a Builder.create method`
        );
    }
    
    // Override the component using a prebuilt component instance
    // We use autoDeserializeComponent to properly handle all field serializers
    builder.override(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        componentClass as any,
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        (defaultBuilderFromFactory: unknown) => {
            // Build a default component to get its serialized values
            let defaultBuilder = builderClass.create();
            defaultBuilder = componentDef.defaults(defaultBuilder);
            const defaultComponent = defaultBuilder.build();
            const defaultSerialized = autoSerializeComponent(defaultComponent);
            
            // Merge: defaults first, then overrides on top
            // This ensures all fields are present even if not in the override
            const mergedData: SerializedComponent = {
                ...defaultSerialized,
                ...overrideData,
            };
            
            const deserializedComponent = autoDeserializeComponent(mergedData);
                        
            // Get the component metadata to access field info
            const metadata = SerializationRegistry.getComponentMetadata(componentClass.name);
            if (!metadata) {
                throw new Error(`Component '${componentClass.name}' not registered`);
            }
            
            // Build fromData input with properly deserialized values
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const fromDataInput: Record<string, any> = { type: componentClass.name };
            for (const fieldMeta of metadata.fields) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                fromDataInput[fieldMeta.fieldName] = (deserializedComponent as any)[fieldMeta.fieldName];
            }
            
            // Now call fromData with properly typed values
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            return builderClass.fromData(fromDataInput as any);
        }
    );
}

/**
 * Check if a component differs from its EntityType defaults.
 * 
 * This is a simple comparison that serializes both and compares.
 * Could be optimized for performance if needed.
 */
function componentDiffersFromDefaults(
    component: BaseComponent,
    componentDef: { componentClass: ComponentClass; defaults: (builder: unknown) => unknown }
): boolean {
    try {
        // Build a default component
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const builderClass = (componentDef.componentClass as any).Builder;
        if (!builderClass?.create) {
            // Can't compare - assume it differs
            return true;
        }
        
        let defaultBuilder = builderClass.create();
        defaultBuilder = componentDef.defaults(defaultBuilder);
        const defaultComponent = defaultBuilder.build();
        
        // Compare serialized forms
        const currentSerialized = autoSerializeComponent(component);
        const defaultSerialized = autoSerializeComponent(defaultComponent);
        
        // Remove the 'type' field for comparison (it's always the same)
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { type: _currentType, ...currentFields } = currentSerialized;
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { type: _defaultType, ...defaultFields } = defaultSerialized;
        
        return JSON.stringify(currentFields) !== JSON.stringify(defaultFields);
    } catch {
        // If comparison fails, assume it differs to be safe
        return true;
    }
}

