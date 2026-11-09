/**
 * Serialization module - decorator-based automatic serialization/deserialization
 */

// Unified field decorator (primary API)
export {
    Field,
    BuiltInSerializers,
    getFieldMetadata,
    FIELDS_METADATA_KEY,
} from './fields';

export type {
    FieldMetadata,
    FieldOptions,
    FieldSerializer,
    RuntimeType,
} from './fields';

export { inferRuntimeType } from './fields';

// Core types
export type { 
    SerializedComponent, 
    DeserializedData,
    AutoserdesBuilder,
    AutoserdesBuilderClass,
    MutatorResult,
    MutatorFunction,
    MutatorMetadata,
    NetworkMutatorMessage,
    SerializablePrimitive,
    MutatorArgs,
} from './types';

// Registry, decorators, and metadata
export {
    Networked,
    NetworkField,  // Alias for Field - kept for compatibility
    Mutator,
    NetworkMutator,  // Deprecated alias for Mutator
    SerializationRegistry,
    isNetworked,
    getNetworkFields,
    getNetworkMutators,
    networkable,
} from './registry';

export type {
    NetworkedOptions,
    NetworkFieldOptions,  // Alias for FieldOptions
    ComponentMetadata,
} from './registry';

// Auto serialization functions
export {
    autoSerializeComponent,
    autoDeserializeComponent,
    autoSerializeComponents,
    autoDeserializeComponents,
    canAutoSerialize,
    getSerializationInfo,
} from './autoserdes';


