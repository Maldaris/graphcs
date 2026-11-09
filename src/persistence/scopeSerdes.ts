import { Entity } from '../core/Entity';
import { BaseComponent } from '../core/Component';
import { getDirtyFlagForComponent } from '../core/Component';
import {
    autoDeserializeComponent,
    autoSerializeComponent,
} from '../serialization/autoserdes';
import { SerializationRegistry } from '../serialization/registry';
import { SerializedComponent } from '../serialization/types';

/**
 * Serialize all @Networked components attached to a scope entity.
 */
export function serializeScopeComponents(scope: Entity): SerializedComponent[] {
    const result: SerializedComponent[] = [];

    for (const component of scope.components.values()) {
        if (!SerializationRegistry.isRegistered(component.type)) {
            console.warn(
                `Component '${component.type}' is not registered for serialization. ` +
                    `Add @Networked() decorator to persist it on map scopes.`,
            );
            continue;
        }

        result.push(autoSerializeComponent(component));
    }

    return result;
}

/**
 * Hydrate scope components from serialized blobs.
 * Replaces any existing component of the same type before adding.
 */
export function hydrateScopeComponents(
    scope: Entity,
    data: readonly SerializedComponent[],
): void {
    for (const blob of data) {
        const metadata = SerializationRegistry.getComponentMetadata(blob.type);
        if (!metadata) {
            throw new Error(`Component '${blob.type}' is not registered for deserialization`);
        }

        if (scope.components.has(blob.type)) {
            scope.removeComponent(metadata.componentClass);
        }

        const component = autoDeserializeComponent(blob);
        scope.addComponent(component);

        const dirtyFlag = getDirtyFlagForComponent(component as BaseComponent);
        scope.markDirty(dirtyFlag);
    }
}
