/**
 * Core types for serialization
 */

import { BaseComponent } from '../core/Component';
// Re-export from core to avoid duplication
export type { MutatorResult, MutatorFunction } from '../core/SystemOperation';

// ============================================
// Serializable Primitive Types
// ============================================

/**
 * Values that can be serialized across worker/network boundaries.
 * This explicitly excludes functions, symbols, class instances, Maps, Sets, etc.
 * 
 * Use this type to constrain values that need to cross serialization boundaries,
 * such as mutator arguments or worker messages.
 */
export type SerializablePrimitive =
    | string
    | number
    | boolean
    | null
    | undefined
    | SerializablePrimitive[]
    | { [key: string]: SerializablePrimitive };

/**
 * Mutator arguments must be serializable primitives.
 * This ensures mutator calls can be sent across worker threads or network.
 */
export type MutatorArgs = SerializablePrimitive[];

/**
 * Serialized component data - a plain object representation of a component
 */
export type SerializedComponent = {
    type: string;
    [key: string]: unknown;
};

/**
 * Deserialized field data passed to Builder.fromData()
 * Fields have already been processed by their serializers
 */
export type DeserializedData = {
    type: string;
    [key: string]: unknown;
};

/**
 * Interface that component builders must implement for autoserdes compatibility.
 * 
 * @example
 * ```typescript
 * static Builder = class implements AutoserdesBuilder<PositionComponent> {
 *     private _x = 0;
 *     private _y = 0;
 *     
 *     static fromData(data: { x: number; y: number }) {
 *         return new this().withX(data.x).withY(data.y);
 *     }
 *     
 *     withX(x: number) { this._x = x; return this; }
 *     withY(y: number) { this._y = y; return this; }
 *     build() { return new PositionComponent(this._x, this._y); }
 * };
 * ```
 */
export interface AutoserdesBuilder<T extends BaseComponent> {
    /** Build and return the component instance */
    build(): T;
}

/**
 * Type for builder classes that have the required static methods.
 * This is the shape that @Networked() validates at registration time.
 */
export type AutoserdesBuilderClass<T extends BaseComponent> = {
    /** Factory method to create a new builder instance */
    create(): AutoserdesBuilder<T>;
    /** Factory method for deserialization - receives pre-deserialized field data */
    fromData(data: DeserializedData): AutoserdesBuilder<T>;
    new(): AutoserdesBuilder<T>;
};

// Import MutatorFunction for use in MutatorMetadata
import { MutatorFunction as MF } from '../core/SystemOperation';

/**
 * Metadata for a single network mutator.
 */
export type MutatorMetadata = {
    /** Name of the mutator (method name) */
    name: string;
    /** The mutator function */
    fn: MF;
};

/**
 * Serializable message format for network transmission of mutator calls.
 * This is what gets sent over the wire from client to server.
 */
export type NetworkMutatorMessage = {
    /** Target entity ID */
    entityId: string;
    /** Component type name (e.g., 'VelocityComponent') */
    componentType: string;
    /** Mutator method name (e.g., 'setVelocity') */
    mutator: string;
    /** Serialized arguments to pass to the mutator */
    args: unknown[];
    /** Client ID for ownership validation */
    clientId: string;
    /** Client tick when mutation was created (for debugging/future rollback) */
    clientTick: number;
};


