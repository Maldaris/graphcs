// Core orchestrators
export { NetworkHost, type NetworkHostConfig } from './NetworkHost';
export { NetworkClient, type NetworkClientConfig, type NetworkClientCallbacks, deserializeComponent } from './NetworkClient';

// Events - Event Classes (use these with .on() and .emit())
export {
  // Host events
  ClientConnectEvent,
  ClientDisconnectEvent,
  ClientJoinRequestEvent,
  ClientJoinEvent,
  GameActionEvent,
  HostErrorEvent,
  // Client events
  ConnectEvent,
  DisconnectEvent,
  JoinAcceptedEvent,
  JoinRejectedEvent,
  WorldStateEvent,
  OperationBatchEvent,
  MutatorResponseEvent,
  GameEventReceived,
  ClientErrorEvent,
} from './events/events';

// Events - Emitter
export {
  ClassEventEmitter,
  type EventListener,
} from './events/NetworkEvents';

// Transport layer
export {
  type Transport,
  type ClientTransport,
  type ServerTransport,
  ConnectionState,
  type TransportEventHandlers,
  type TransportConfig,
} from './transport/Transport';
export { WebSocketServerTransport, type WebSocketServerConfig } from './transport/WebSocketServerTransport';
export { WebSocketClientTransport, type WebSocketClientConfig } from './transport/WebSocketClientTransport';

// Channels
export type { Channel, ServerChannel, ClientChannel } from './channels/Channel';
export { StateChannel, type StateChannelConfig } from './channels/StateChannel';
export { MutatorChannel, type MutatorChannelConfig } from './channels/MutatorChannel';
export {
  ServerControlChannel,
  ClientControlChannel,
  type ControlChannelConfig,
  type ControlChannelCallbacks,
  type ClientControlCallbacks,
} from './channels/ControlChannel';
export {
  ServerEventChannel,
  ClientEventChannel,
  type EventChannelConfig,
  type EventHandler,
  type ClientEventHandler,
} from './channels/EventChannel';

// Messages - Types
export {
  ChannelType,
  type MessageEnvelope,
  type SerializedComponent,
  type SerializedEntity,
  PROTOCOL_VERSION,
  DEFAULT_HEARTBEAT_INTERVAL,
  DEFAULT_SYNC_RATE,
} from './messages/types';

// Messages - Decorators and Registry
export {
  Message,
  MessageField,
  MessageRegistry,
  type MessageMetadata,
  type MessageFieldMetadata,
  type MessageBuilder,
  type MessageBuilderClass,
  type MessageClass,
  type MessageOptions,
  type MessageFieldOptions,
} from './messages/decorators';

// Messages - Factory
export { MessageFactory } from './messages/factory';

// Messages - Classes
export { JoinRequest, JoinResponse, Leave, Heartbeat, HeartbeatAck } from './messages/control';
export {
  WorldState,
  OperationBatch,
  type NetworkOperation,
  type SetComponentOperation,
  type RemoveComponentOperation,
  type CreateEntityOperation,
  type DeleteEntityOperation,
  type MoveEntityOperation,
  NetworkOperationFactory,
  isSetComponentOp,
  isRemoveComponentOp,
  isCreateEntityOp,
  isDeleteEntityOp,
  isMoveEntityOp,
} from './messages/state';
export { MutatorRequest, MutatorResponse } from './messages/mutator';
export { ServerEvent, ClientEvent } from './messages/event';

// Handlers - Registry and Types
export {
  MessageHandlerRegistry,
  type IMessageHandler,
  type MessageHandlerClass,
  type HandlerContext,
  type HandlerResult,
  type HandlerMetadata,
  MessageHandler,
  HandlerFor,
} from './handlers';

// Handlers - Control Channel
export {
  type ControlHandlerContext,
  type JoinRequestResult,
  JoinRequestHandler,
  HeartbeatHandler,
  LeaveHandler,
} from './handlers/control';

// Visibility - Camera-based entity filtering
export {
  type CameraViewportConfig,
  type CameraTransform,
  type ResyncCallback,
  type VisibilityFilter,
  getEffectiveViewport,
  getVisibilityBounds,
  isPointInBounds,
  EntityResyncRequestEvent,
  SpatialVisibilityFilter,
  CameraCleanupSystem,
  CameraCleanupSystemBuilder,
} from './visibility';