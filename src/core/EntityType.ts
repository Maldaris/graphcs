import { BaseComponent, ComponentClass } from './Component';
import { EntityTypeRegistry } from './EntityTypeRegistry';

/**
 * Type for a component builder class with create() method.
 * This represents the static Builder class on components.
 * 
 * Uses a generic builder type B to allow any builder shape with with* methods.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ComponentBuilderClass<B = any> = {
    create(): B;
};

/**
 * Configuration for spatial indexing of entities in the database.
 * 
 * Specifies which component and fields contain the entity's position,
 * enabling efficient spatial queries via indexed database columns.
 * 
 * This is the runtime storage type - field names are strings.
 * Use the spatialConfig() helper for type-safe construction.
 */
export type SpatialConfig = {
    /** The component class containing spatial data */
    componentClass: ComponentClass;
    /** Field name for X coordinate */
    xField: string;
    /** Field name for Y coordinate */
    yField: string;
};

/**
 * Helper function to create a type-safe SpatialConfig.
 * 
 * Provides type inference so that xField and yField are validated
 * against the component class at compile time.
 * 
 * @example
 * ```typescript
 * .withSpatialConfig(spatialConfig(PositionComponent, 'x', 'y'))
 * // Compile error if 'x' or 'y' don't exist on PositionComponent
 * ```
 */
export function spatialConfig<T extends BaseComponent>(
    componentClass: ComponentClass<T>,
    xField: keyof T & string,
    yField: keyof T & string
): SpatialConfig {
    return { componentClass, xField, yField };
}

/**
 * Configuration for a component within an EntityType.
 * 
 * Uses 'any' for the builder type to allow flexible builder patterns
 * while maintaining component class type safety.
 */
export type EntityTypeComponent<T extends BaseComponent = BaseComponent> = {
    /** The component class */
    componentClass: ComponentClass<T>;
    /** Function that configures the builder with default values */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    defaults: (builder: any) => any;
    /** 
     * If true, the defaults are used directly. 
     * If false, the component MUST be overridden when creating an instance.
     */
    inherit: boolean;
};

/**
 * Defines a reusable entity template (prefab) with a set of components and their defaults.
 * 
 * EntityTypes are registered in the EntityTypeRegistry and used by EntityFactory
 * to create entity instances with consistent component configurations.
 * 
 * @example
 * ```typescript
 * // Define a Player entity type
 * EntityType.Builder.create()
 *     .withTypeName('Player')
 *     .withLoadOrder(50)
 *     .withComponent(PositionComponent, b => b.withX(0).withY(0), false)
 *     .withComponent(AppearanceComponent, b => b.withShape('rectangle'), true)
 *     .register();
 * ```
 */
export class EntityType {
    /** Unique name identifying this entity type */
    readonly typeName: string;
    
    /** 
     * Load order for deterministic initialization (lower = earlier).
     * Useful when entity types depend on each other.
     */
    readonly loadOrder: number;
    
    /** Component configurations for this entity type */
    readonly components: EntityTypeComponent[];
    
    /** 
     * Optional spatial configuration for database indexing.
     * When set, entities of this type have their position extracted
     * and stored in indexed columns for efficient spatial queries.
     */
    readonly spatialConfig?: SpatialConfig;

    /**
     * @internal Use EntityType.Builder to create instances
     */
    constructor(
        typeName: string,
        loadOrder: number,
        components: EntityTypeComponent[],
        spatialConfig?: SpatialConfig
    ) {
        this.typeName = typeName;
        this.loadOrder = loadOrder;
        this.components = components;
        this.spatialConfig = spatialConfig;
    }

    /**
     * Get a component configuration by its class.
     * @param componentClass - The component class to find
     * @returns The component configuration or undefined
     */
    getComponentConfig<T extends BaseComponent>(
        componentClass: ComponentClass<T>
    ): EntityTypeComponent<T> | undefined {
        return this.components.find(
            c => c.componentClass === componentClass
        ) as EntityTypeComponent<T> | undefined;
    }

    /**
     * Check if this entity type has a specific component.
     * @param componentClass - The component class to check
     * @returns True if the component is part of this entity type
     */
    hasComponent<T extends BaseComponent>(componentClass: ComponentClass<T>): boolean {
        return this.components.some(c => c.componentClass === componentClass);
    }

    /**
     * Get all components that require override (inherit: false).
     * @returns Array of component classes that must be overridden
     */
    getRequiredOverrides(): ComponentClass[] {
        return this.components
            .filter(c => !c.inherit)
            .map(c => c.componentClass);
    }

    /**
     * Builder for creating EntityType instances with a fluent API.
     */
    static Builder = class EntityTypeBuilder {
        _typeName = '';
        _loadOrder = 50;
        _components: EntityTypeComponent[] = [];
        _spatialConfig?: SpatialConfig;

        /**
         * Create a new EntityTypeBuilder instance.
         */
        static create(): EntityTypeBuilder {
            return new this();
        }

        /**
         * Set the unique type name for this entity type.
         * @param name - The type name (e.g., 'Player', 'Box')
         */
        withTypeName(name: string): this {
            this._typeName = name;
            return this;
        }

        /**
         * Set the load order (lower = earlier initialization).
         * @param order - The load order value (default: 50)
         */
        withLoadOrder(order: number): this {
            this._loadOrder = order;
            return this;
        }

        /**
         * Add a component to this entity type.
         * 
         * @param componentClass - The component class (must have static Builder)
         * @param defaults - Function to configure default values on the builder
         * @param inherit - If true, defaults are used; if false, must be overridden
         * 
         * @example
         * ```typescript
         * .withComponent(PositionComponent, b => b.withX(0).withY(0), false)
         * ```
         */
        withComponent<T extends BaseComponent, B>(
            componentClass: ComponentClass<T> & { Builder: ComponentBuilderClass<B> },
            defaults: (builder: B) => B,
            inherit: boolean = true
        ): this {
            this._components.push({
                componentClass,
                defaults,
                inherit,
            });
            return this;
        }
        
        /**
         * Configure spatial indexing for this entity type.
         * 
         * When set, entities of this type will have their position
         * extracted during save and stored in indexed database columns
         * for efficient spatial queries.
         * 
         * @param config - SpatialConfig created via spatialConfig() helper
         * 
         * @example
         * ```typescript
         * .withSpatialConfig(spatialConfig(PositionComponent, 'x', 'y'))
         * ```
         */
        withSpatialConfig(config: SpatialConfig): this {
            this._spatialConfig = config;
            return this;
        }

        /**
         * Build the EntityType without registering it.
         * @throws Error if typeName is empty
         */
        build(): EntityType {
            if (!this._typeName) {
                throw new Error('EntityType requires a typeName');
            }
            return new EntityType(
                this._typeName,
                this._loadOrder,
                this._components,
                this._spatialConfig
            );
        }

        /**
         * Build and register the EntityType in the global registry.
         * @returns The created and registered EntityType
         */
        register(): EntityType {
            const entityType = this.build();
            EntityTypeRegistry.register(entityType);
            return entityType;
        }
    };
}

// TypeScript alias for the nested builder class
export type EntityTypeBuilder = InstanceType<typeof EntityType.Builder>;

