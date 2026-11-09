import { BaseComponent, ComponentClass } from './Component';
import { Entity } from './Entity';
import { EntityType, EntityTypeComponent, ComponentBuilderClass } from './EntityType';
import { EntityTypeRegistry } from './EntityTypeRegistry';
import { generateEntityId } from '../utils/EntityId';

/**
 * Type for a component class that has a static Builder.
 */
export type ComponentWithBuilder<T extends BaseComponent = BaseComponent> =
    ComponentClass<T> & { Builder: ComponentBuilderClass };

/**
 * Builder for creating entity instances from an EntityType.
 */
export class EntityInstanceBuilder {
    private _entityType: EntityType;
    private _entityId?: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private _overrides = new Map<ComponentClass, (builder: any) => any>();

    constructor(entityType: EntityType) {
        this._entityType = entityType;
    }

    getEntityType(): EntityType {
        return this._entityType;
    }

    withId(id: string): this {
        this._entityId = id;
        return this;
    }

    override<T extends BaseComponent, B>(
        componentClass: ComponentClass<T> & { Builder: ComponentBuilderClass<B> },
        overrideFn: (builder: B) => B
    ): this {
        this._overrides.set(componentClass, overrideFn);
        return this;
    }

    build(): Entity {
        this.validateRequiredOverrides();

        const entityId = this._entityId ?? generateEntityId();
        const entity = new Entity(entityId);

        for (const componentConfig of this._entityType.components) {
            const component = this.buildComponent(componentConfig);
            entity.addComponent(component);
        }

        entity.setPrefabType(this._entityType);
        return entity;
    }

    buildComponents(): BaseComponent[] {
        this.validateRequiredOverrides();

        const components: BaseComponent[] = [];

        for (const componentConfig of this._entityType.components) {
            const component = this.buildComponent(componentConfig);
            components.push(component);
        }

        return components;
    }

    getEntityId(): string {
        if (!this._entityId) {
            this._entityId = generateEntityId();
        }
        return this._entityId;
    }

    hasOverride<T extends BaseComponent>(componentClass: ComponentClass<T>): boolean {
        return this._overrides.has(componentClass);
    }

    private validateRequiredOverrides(): void {
        const required = this._entityType.getRequiredOverrides();
        const missing: string[] = [];

        for (const componentClass of required) {
            if (!this._overrides.has(componentClass)) {
                missing.push(componentClass.name);
            }
        }

        if (missing.length > 0) {
            throw new Error(
                `EntityType '${this._entityType.typeName}' requires overrides for: ${missing.join(', ')}. ` +
                `Use .override(ComponentClass, b => b.with*(...)) to provide values.`
            );
        }
    }

    private buildComponent(config: EntityTypeComponent): BaseComponent {
        const { componentClass, defaults } = config;

        const builderClass = (componentClass as ComponentWithBuilder).Builder;
        if (!builderClass || typeof builderClass.create !== 'function') {
            throw new Error(
                `Component '${componentClass.name}' does not have a valid Builder with create() method`
            );
        }

        let builder = builderClass.create();
        builder = defaults(builder);

        const overrideFn = this._overrides.get(componentClass);
        if (overrideFn) {
            builder = overrideFn(builder);
        }

        if (typeof builder.build !== 'function') {
            throw new Error(
                `Builder for '${componentClass.name}' does not have a build() method`
            );
        }

        return builder.build();
    }
}

/**
 * Factory for creating entity instances from registered EntityType prefab tokens.
 */
export class EntityFactory {
    static create(
        prefabType: EntityType,
        configure?: (builder: EntityInstanceBuilder) => EntityInstanceBuilder
    ): Entity {
        EntityTypeRegistry.get(prefabType);

        let builder = new EntityInstanceBuilder(prefabType);

        if (configure) {
            builder = configure(builder);
        }

        return builder.build();
    }

    static createComponents(
        prefabType: EntityType,
        configure?: (builder: EntityInstanceBuilder) => EntityInstanceBuilder
    ): BaseComponent[] {
        EntityTypeRegistry.get(prefabType);

        let builder = new EntityInstanceBuilder(prefabType);

        if (configure) {
            builder = configure(builder);
        }

        return builder.buildComponents();
    }

    static builder(prefabType: EntityType): EntityInstanceBuilder {
        EntityTypeRegistry.get(prefabType);
        return new EntityInstanceBuilder(prefabType);
    }
}
