import { EntityType } from './EntityType';
import { Entity } from './Entity';

/**
 * Global registry for EntityType definitions.
 *
 * Runtime code uses exported EntityType const references as prefab tokens.
 * String names are resolved only at persistence/network serde boundaries.
 */
export class EntityTypeRegistry {
    private static types = new Map<string, EntityType>();

    static register(type: EntityType): void {
        if (this.types.has(type.typeName)) {
            throw new Error(
                `EntityType '${type.typeName}' is already registered. ` +
                `Use EntityTypeRegistry.clear() in tests or choose a different name.`
            );
        }
        this.types.set(type.typeName, type);
    }

    /**
     * Resolve a persisted or wire-format type name to an EntityType.
     * Use only at serde boundaries — runtime code should hold EntityType refs.
     */
    static resolveByName(typeName: string): EntityType | undefined {
        return this.types.get(typeName);
    }

    /**
     * Validate that a prefab token is registered and return it.
     */
    static get(type: EntityType): EntityType {
        if (!this.types.has(type.typeName)) {
            throw new Error(
                `EntityType '${type.typeName}' is not registered. Did you forget to import its module?`
            );
        }
        return type;
    }

    static has(type: EntityType): boolean {
        return this.types.has(type.typeName);
    }

    static getAll(): EntityType[] {
        return Array.from(this.types.values());
    }

    static getByLoadOrder(): EntityType[] {
        return this.getAll().sort((a, b) => a.loadOrder - b.loadOrder);
    }

    static clear(): void {
        this.types.clear();
    }

    static upsert(type: EntityType): void {
        this.types.set(type.typeName, type);
    }

    static unregister(type: EntityType): boolean {
        return this.types.delete(type.typeName);
    }

    static get count(): number {
        return this.types.size;
    }

    /**
     * Find the EntityType that matches an entity.
     * Fast path: entity.prefabType reference. Fallback: component matching.
     */
    static getForEntity(entity: Entity): EntityType | undefined {
        if (entity.prefabType) {
            return entity.prefabType;
        }

        const entityComponentClasses = new Set(
            Array.from(entity.components.values()).map(c => c.constructor)
        );

        let bestMatch: EntityType | undefined;
        let bestMatchCount = 0;

        for (const entityType of this.types.values()) {
            let allMatch = true;
            let matchCount = 0;

            for (const componentDef of entityType.components) {
                if (entityComponentClasses.has(componentDef.componentClass)) {
                    matchCount++;
                } else {
                    allMatch = false;
                    break;
                }
            }

            if (allMatch && matchCount > bestMatchCount) {
                bestMatch = entityType;
                bestMatchCount = matchCount;
            }
        }

        return bestMatch;
    }
}
