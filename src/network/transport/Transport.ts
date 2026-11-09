/**
 * Connection state for a transport
 */
export enum ConnectionState {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  RECONNECTING = 'reconnecting',
}

/**
 * Event handlers for transport lifecycle
 */
export type TransportEventHandlers = {
  onConnect?: (clientId: string) => void;
  onDisconnect?: (clientId: string, reason?: string) => void;
  onMessage?: (clientId: string, data: string) => void;
  onError?: (clientId: string, error: Error) => void;
};

/**
 * Configuration for transport
 */
export type TransportConfig = {
  /** Event handlers */
  handlers?: TransportEventHandlers;
};

/**
 * Abstract transport interface for network communication.
 * Implementations can use WebSocket, WebRTC, or other protocols.
 */
export interface Transport {
  /**
   * Start the transport (listen for connections on server, connect on client)
   */
  start(): Promise<void>;

  /**
   * Stop the transport and close all connections
   */
  stop(): Promise<void>;

  /**
   * Send data to a specific client
   * @param clientId The client to send to
   * @param data The data to send (JSON string)
   */
  send(clientId: string, data: string): void;

  /**
   * Broadcast data to all connected clients
   * @param data The data to send (JSON string)
   */
  broadcast(data: string): void;

  /**
   * Get current connection state
   */
  getState(): ConnectionState;

  /**
   * Get list of connected client IDs (server only)
   */
  getConnectedClients(): string[];

  /**
   * Check if a specific client is connected
   */
  isClientConnected(clientId: string): boolean;

  /**
   * Set event handlers
   */
  setHandlers(handlers: TransportEventHandlers): void;
}

/**
 * Client-side transport interface (extends base with client-specific methods)
 */
export interface ClientTransport extends Transport {
  /**
   * Get the local client ID assigned by server
   */
  getClientId(): string | null;
}

/**
 * Server-side transport interface (extends base with server-specific methods)
 */
export interface ServerTransport extends Transport {
  /**
   * Disconnect a specific client
   */
  disconnectClient(clientId: string, reason?: string): void;
}

