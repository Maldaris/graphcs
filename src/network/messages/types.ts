/**
 * Channel types for different message semantics
 */
export enum ChannelType {
  /** Entity/component state updates - uses autoserdes */
  STATE = 'state',
  /** Client mutation requests - validated by server */
  MUTATOR = 'mutator',
  /** One-shot notifications (collisions, achievements, etc.) */
  EVENT = 'event',
  /** Connection management (join, leave, heartbeat) */
  CONTROL = 'control',
}

/**
 * Standard message envelope wrapping all network messages
 */
export type MessageEnvelope<T = unknown> = {
  /** Channel this message belongs to */
  channel: ChannelType;
  /** Sequence number for ordering/deduplication */
  sequence: number;
  /** Server timestamp when message was created */
  timestamp: number;
  /** The actual message payload */
  payload: T;
};

// ============================================
// Control Channel Messages
// ============================================

export type JoinRequestPayload = {
  type: 'join_request';
  playerName: string;
  /** Client protocol version for compatibility checking */
  protocolVersion: number;
};

export type JoinResponsePayload = {
  type: 'join_response';
  success: boolean;
  clientId?: string;
  reason?: string;
};

export type LeavePayload = {
  type: 'leave';
  reason?: string;
};

export type HeartbeatPayload = {
  type: 'heartbeat';
  clientTime: number;
};

export type HeartbeatAckPayload = {
  type: 'heartbeat_ack';
  clientTime: number;
  serverTime: number;
};

export type ControlPayload =
  | JoinRequestPayload
  | JoinResponsePayload
  | LeavePayload
  | HeartbeatPayload
  | HeartbeatAckPayload;

// ============================================
// State Channel Messages
// ============================================

/**
 * Serialized component data (from autoserdes)
 */
export type SerializedComponent = {
  type: string;
  [key: string]: unknown;
};

/**
 * Serialized entity with its components (used for initial WorldState)
 */
export type SerializedEntity = {
  id: string;
  parentId: string | null;
  /** Slot ID if this entity is in a parent's named slot (null if unslotted or orphan) */
  slotId: string | null;
  components: Record<string, SerializedComponent>;
  /** Registered slot IDs for this entity (for containers with InventoryComponent etc.) */
  registeredSlots?: string[];
};

/**
 * Network operation types for state replication
 */
export type NetworkOperationType =
  | 'set_component'
  | 'remove_component'
  | 'create_entity'
  | 'delete_entity'
  | 'move_entity';

export type WorldStatePayload = {
  type: 'world_state';
  /** Full entity snapshot (initial sync) */
  entities: SerializedEntity[];
  /** Server tick when this state was captured */
  serverTick: number;
};

export type OperationBatchPayload = {
  type: 'operation_batch';
  /** Operations to apply */
  operations: Array<{
    op: NetworkOperationType;
    entityId?: string;
    parentId?: string | null;
    newParentId?: string;
    componentType?: string;
    component?: SerializedComponent;
    components?: SerializedComponent[];
    serverTick: number;
  }>;
  /** Server tick for this batch */
  serverTick: number;
};

export type StatePayload =
  | WorldStatePayload
  | OperationBatchPayload;

// ============================================
// Mutator Channel Messages
// ============================================

export type MutatorRequestPayload = {
  type: 'mutator_request';
  /** Entity to mutate */
  entityId: string;
  /** Component type name */
  componentType: string;
  /** Mutator method name */
  mutator: string;
  /** Arguments to pass to mutator */
  args: unknown[];
  /** Client's local tick for reconciliation */
  clientTick: number;
};

export type MutatorResponsePayload = {
  type: 'mutator_response';
  /** Whether the mutation was accepted */
  success: boolean;
  /** Original client tick for matching */
  clientTick: number;
  /** Server tick when processed */
  serverTick: number;
  /** Error reason if rejected */
  reason?: string;
};

export type MutatorPayload =
  | MutatorRequestPayload
  | MutatorResponsePayload;

// ============================================
// Event Channel Messages
// ============================================

/** Server→Client game event */
export type GameEventPayload = {
  type: 'game_event';
  /** Event type identifier */
  eventType: string;
  /** Entity that triggered the event (if any) */
  sourceEntityId?: string;
  /** Target entity (if any) */
  targetEntityId?: string;
  /** Event-specific data */
  data: Record<string, unknown>;
  /** Server tick when event occurred */
  serverTick: number;
};

/** Client→Server event request */
export type ClientEventPayload = {
  type: 'client_event';
  /** Event type identifier */
  eventType: string;
  /** Target entity ID (defaults to world root if not provided) */
  targetEntityId?: string;
  /** Event-specific data */
  data: Record<string, unknown>;
  /** Client tick when event was created */
  clientTick: number;
};

export type EventPayload = GameEventPayload | ClientEventPayload;

// ============================================
// Union Types
// ============================================

export type AnyPayload =
  | ControlPayload
  | StatePayload
  | MutatorPayload
  | EventPayload;

/**
 * Typed message envelope for specific channel
 */
export type ControlMessage = MessageEnvelope<ControlPayload>;
export type StateMessage = MessageEnvelope<StatePayload>;
export type MutatorMessage = MessageEnvelope<MutatorPayload>;
export type EventMessage = MessageEnvelope<EventPayload>;

export type AnyMessage = MessageEnvelope<AnyPayload>;

// ============================================
// Protocol Constants
// ============================================

/** Current protocol version */
export const PROTOCOL_VERSION = 1;

/** Default heartbeat interval in ms */
export const DEFAULT_HEARTBEAT_INTERVAL = 5000;

/** Default state sync rate in Hz */
export const DEFAULT_SYNC_RATE = 20;

