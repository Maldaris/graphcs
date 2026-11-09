import { HandlerContext } from '../types';

/**
 * Extended context for control channel handlers.
 * Adds control-specific callbacks and state.
 */
export type ControlHandlerContext = HandlerContext & {
  /** Callback to approve/reject join requests */
  onJoinRequest?: (clientId: string, playerName: string) => boolean | Promise<boolean>;
  /** Callback after join is approved and response sent */
  onJoinApproved?: (clientId: string, playerName: string) => void;
  /** Callback when client leaves */
  onLeave?: (clientId: string, reason?: string) => void;
  /** Callback when heartbeat received (for external listeners) */
  onHeartbeat?: (clientId: string, rtt: number) => void;
  /** Internal callback to update channel's heartbeat tracking */
  updateHeartbeatTime: (clientId: string, time: number) => void;
  /** Start heartbeat monitoring for a client */
  startHeartbeat: (clientId: string) => void;
  /** Stop heartbeat monitoring for a client */
  stopHeartbeat: (clientId: string) => void;
  /** Protocol version for validation */
  protocolVersion: number;
};

/**
 * Result type for join request handler
 */
export type JoinRequestResult = {
  approved: boolean;
  reason?: string;
};

