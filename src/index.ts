// Enable Immer plugins for advanced component support
// - MapSet: Required for Map/Set fields in components (e.g., CompositeStructureComponent._attachedLayers)
// - Patches: Enables change tracking for potential network delta sync and undo/redo
import { enableMapSet, enablePatches } from 'immer';
enableMapSet();
enablePatches();

// Core exports
export { Entity, type EntityBuilder, type WorldEventDispatcher } from './core/Entity';
export * from './core/Component';
export * from './core/System';
export * from './core/BatchProcessingSystem';
export * from './core/SystemOperation';
export * from './core/SystemFrequency';
export * from './core/World';
export * from './core/WorldEvents';
export * from './core/ScopeEntity';
export * from './core/RootScopeEntity';
export * from './core/ScopeEvents';
export * from './core/AffineTransform';
export * from './core/ReplicatedWorld';
export * from './core/DirtyFlag';
export * from './core/EventDispatcher';
export * from './core/Ownership';
export * from './core/OwnershipFilter';
export * from './core/EntityType';
export * from './core/EntityTypeRegistry';
export * from './core/EntityFactory';

// Scheduler (callbacks and coroutines)
export * from './core/scheduler';

// Components
export * from './components/Vector3';
export * from './components/Position';
export * from './components/Velocity';
export * from './components/ClientRef';
export * from './components/ScopeBoundary';

// Rendering
export * from './render';

// World layers (physical/spatial ordering)
export * from './world';

// Projections
export * from './projections/Projection';
export * from './projections/SpatialProjection';
export * from './projections/LayeredSpatialProjection';
export * from './projections/ComponentIndex';
export * from './projections/ContainerWalkProjection';

// Utilities
export * from './utils/EntityId';
// Event system
export { 
  EventRegistry,
  GameEvent,
  EventField,   // Alias for Field - kept for compatibility
  Field,        // Unified field decorator (use this for new code)
  BaseEvent,
  // Event serialization
  serializeEvent,
  deserializeEvent,
  canSerializeEvent,
} from './utils/EventTypes';
export type {
  EventClass,
  EventMetadata,
  GameEventOptions,
  EventBuilder,
  EventBuilderClass,
  SerializedEvent,
} from './utils/EventTypes';
// Input events
export {
  DEFAULT_MODIFIERS,
  KeyInputEvent,
  type MouseButton,
  PointerInputEvent,
} from './utils/InputEvents';
export type { InputModifiers } from './utils/InputEvents';
// Input mapping (hotkeys)
export {
  Keys,
  InputMappingRegistry,
  Hotkey,
} from './input/InputMapping';
export type {
  KeyCode,
  HotkeyModifiers,
  HotkeyBinding,
  HotkeyMappableBuilder,
} from './input/InputMapping';
// Movement events (with default hotkey bindings)
export {
  MovementEvent,
  MoveUpEvent,
  MoveDownEvent,
  MoveLeftEvent,
  MoveRightEvent,
} from './input/MovementEvents';
export type { Direction } from './input/MovementEvents';
// Input mapping system
export { InputMappingSystem } from './input/InputMappingSystem';

// Serialization - export everything except MutatorFunction/MutatorResult (already in SystemOperation)
export type {
  SerializedComponent,
  DeserializedData,
  AutoserdesBuilder,
  AutoserdesBuilderClass,
  MutatorMetadata,
  NetworkMutatorMessage,
  SerializablePrimitive,
  MutatorArgs,
} from './serialization/types';
export {
  Networked,
  NetworkField,
  Mutator,
  NetworkMutator,  // Deprecated alias for Mutator
  SerializationRegistry,
  isNetworked,
  getNetworkFields,
  getNetworkMutators,
  networkable,
  BuiltInSerializers,
  inferRuntimeType,
} from './serialization/registry';
export type {
  NetworkedOptions,
  NetworkFieldOptions,
  FieldSerializer,
  FieldMetadata,
  RuntimeType,
  ComponentMetadata,
} from './serialization/registry';
export {
  autoSerializeComponent,
  autoDeserializeComponent,
  autoSerializeComponents,
  autoDeserializeComponents,
  canAutoSerialize,
  getSerializationInfo,
} from './serialization/autoserdes';

// Network - selective exports to avoid conflicts
// Core orchestrators
export { NetworkHost, type NetworkHostConfig } from './network/NetworkHost';
export { NetworkClient, type NetworkClientConfig, type NetworkClientCallbacks, deserializeComponent } from './network/NetworkClient';

// Network events (lifecycle events for NetworkHost/NetworkClient)
// All lifecycle events now extend BaseEvent and use @GameEvent({ immediate: true })
export {
  ClientConnectEvent,
  ClientDisconnectEvent,
  ClientJoinRequestEvent,
  ClientJoinEvent,
  GameActionEvent,
  HostErrorEvent,
  ConnectEvent,
  DisconnectEvent,
  JoinAcceptedEvent,
  JoinRejectedEvent,
  WorldStateEvent,
  OperationBatchEvent,
  MutatorResponseEvent,
  GameEventReceived,
  ClientErrorEvent,
} from './network/events/events';
export { ClassEventEmitter } from './network/events/NetworkEvents';
export type { EventListener, EmittableClass } from './network/events/NetworkEvents';

// Transport
export { ConnectionState } from './network/transport/Transport';
export type {
  Transport,
  ClientTransport,
  ServerTransport,
  TransportEventHandlers,
  TransportConfig,
} from './network/transport/Transport';
export { WebSocketServerTransport, type WebSocketServerConfig } from './network/transport/WebSocketServerTransport';
export { WebSocketClientTransport, type WebSocketClientConfig } from './network/transport/WebSocketClientTransport';

// Channels
export type { Channel, ServerChannel, ClientChannel } from './network/channels/Channel';
export { StateChannel, type StateChannelConfig } from './network/channels/StateChannel';
export { MutatorChannel, type MutatorChannelConfig } from './network/channels/MutatorChannel';
export {
  ServerControlChannel,
  ClientControlChannel,
  type ControlChannelConfig,
  type ControlChannelCallbacks,
  type ClientControlCallbacks,
} from './network/channels/ControlChannel';
export {
  ServerEventChannel,
  ClientEventChannel,
  type EventChannelConfig,
  type EventHandler,
} from './network/channels/EventChannel';

// Messages - types (SerializedComponent/SerializedEntity come from serialization and ReplicatedWorld)
export {
  ChannelType,
  type MessageEnvelope,
  PROTOCOL_VERSION,
  DEFAULT_HEARTBEAT_INTERVAL,
  DEFAULT_SYNC_RATE,
} from './network/messages/types';
export {
  Message,
  MessageField,
  MessageRegistry,
} from './network/messages/decorators';
export type {
  MessageMetadata,
  MessageFieldMetadata,
  MessageBuilder,
  MessageBuilderClass,
  MessageClass,
  MessageOptions,
  MessageFieldOptions,
} from './network/messages/decorators';
export { MessageFactory } from './network/messages/factory';
export { JoinRequest, JoinResponse, Leave, Heartbeat, HeartbeatAck } from './network/messages/control';
export {
  WorldState,
  OperationBatch,
  NetworkOperationFactory,
  isSetComponentOp,
  isRemoveComponentOp,
  isCreateEntityOp,
  isDeleteEntityOp,
  isMoveEntityOp,
} from './network/messages/state';
// Note: NetworkOperation type comes from ReplicatedWorld
// Note: SetComponentOperation etc come from SystemOperation
export { MutatorRequest, MutatorResponse } from './network/messages/mutator';
export { ServerEvent } from './network/messages/event';

// Handlers
export { MessageHandlerRegistry, MessageHandler, HandlerFor } from './network/handlers';
export type {
  IMessageHandler,
  MessageHandlerClass,
  HandlerContext,
  HandlerResult,
  HandlerMetadata,
} from './network/handlers';
export {
  type ControlHandlerContext,
  type JoinRequestResult,
  JoinRequestHandler,
  HeartbeatHandler,
  LeaveHandler,
} from './network/handlers/control';

// Persistence is exported separately via '@phoenix-sector/graphcs/persistence'
// to avoid bundling better-sqlite3 in client builds.
// Import like: import { MapLoader } from '@phoenix-sector/graphcs/persistence';
// Requires moduleResolution: "node16" or higher in consuming tsconfig.

// Map lifecycle events (these are safe for client-side)
export { MapLoadedEvent, MapUnloadedEvent } from './core/WorldEvents';

// Graph change events (parent/child relationship changes)
export { ChildAddedEvent, ChildRemovedEvent, SlotDetachEvent } from './events/graph';

// Container interaction events (inventory operations)
export {
  TransferRequestEvent,
  TransferRejectedEvent,
  PickupRequestEvent,
  DropRequestEvent,
  SlotInteractionEvent,
  type TransferLocation,
  type TransferRejectionReason,
  type InteractionButton,
} from './events/container';

// UI reactivity events
export { UIComponentChangedEvent, type ComponentClass } from './events/ui';

// Systems
export { UIStateSystem } from './systems';
