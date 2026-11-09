import { Entity } from "../../core/Entity";
import { EntityId } from "../../utils/EntityId";
import { EntityWalk, EntityWalkResult } from "../Projection";
import { DirtyFlag } from "../../core/DirtyFlag";

export class ComponentIndexWalk implements EntityWalk {
    private componentTypes: string[] = [];
    private currentTypeIndex: number = 0;
    private currentEntityIterator: Iterator<EntityId> | null = null;

    constructor(
        private index: Map<string, Set<EntityId>>,
        private entityComponents: Map<EntityId, Set<string>>,
        private entityLookup: Map<EntityId, Entity>,
        private dirtyFlags?: DirtyFlag
    ) {
        // Initialize component types from the index
        this.componentTypes = Array.from(this.index.keys());
        this.initializeCurrentIterator();
    }

    private initializeCurrentIterator(): void {
        if (this.currentTypeIndex < this.componentTypes.length) {
            const componentType = this.componentTypes[this.currentTypeIndex];
            const entities = this.index.get(componentType);
            this.currentEntityIterator = entities ? entities.values() : null;
        } else {
            this.currentEntityIterator = null;
        }
    }

    next(): EntityWalkResult {
        while (this.currentTypeIndex < this.componentTypes.length) {
            if (!this.currentEntityIterator) {
                this.currentTypeIndex++;
                this.initializeCurrentIterator();
                continue;
            }

            const iterResult = this.currentEntityIterator.next();
            if (iterResult.done) {
                // Move to next component type
                this.currentTypeIndex++;
                this.initializeCurrentIterator();
                continue;
            }

            const entityId = iterResult.value;
            const entity = this.entityLookup.get(entityId);
            
            if (entity) {
                // Apply dirty flag filtering if specified
                if (this.dirtyFlags !== undefined && this.dirtyFlags !== DirtyFlag.ALWAYS) {
                    if (!entity.isDirty(this.dirtyFlags)) {
                        continue; // Skip this entity and get the next one
                    }
                }
                
                return { entity, done: false };
            }
        }
        
        return { entity: null, done: true };
    }

    [Symbol.iterator](): Iterator<EntityWalkResult> {
        return {
            next: () => {
                const result = this.next();
                return {
                    value: result,
                    done: result.done
                };
            },
            return: (value?: unknown) => ({ done: true, value }),
            throw: (error: unknown) => {
                throw error;
            }
        };
    }
}