import {
  ClientTransport,
  ConnectionState,
  TransportEventHandlers,
} from './Transport';

/**
 * Configuration for WebSocket client transport
 */
export type WebSocketClientConfig = {
  /** WebSocket server URL (e.g., ws://localhost:3000) */
  url: string;
  /** Whether to automatically reconnect on disconnect */
  autoReconnect?: boolean;
  /** Delay between reconnection attempts in ms */
  reconnectDelay?: number;
  /** Maximum reconnection attempts (0 = unlimited) */
  maxReconnectAttempts?: number;
  /** Event handlers */
  handlers?: TransportEventHandlers;
};

/**
 * WebSocket-based client transport implementation.
 * Works in both browser and Node.js environments.
 */
export class WebSocketClientTransport implements ClientTransport {
  socket: WebSocket | null = null;
  state: ConnectionState = ConnectionState.DISCONNECTED;
  handlers: TransportEventHandlers = {};
  config: WebSocketClientConfig;
  clientId: string | null = null;
  reconnectAttempts = 0;
  reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(config: WebSocketClientConfig) {
    this.config = {
      autoReconnect: false,
      reconnectDelay: 1000,
      maxReconnectAttempts: 5,
      ...config,
    };
    if (config.handlers) {
      this.handlers = config.handlers;
    }
  }

  async start(): Promise<void> {
    if (this.state !== ConnectionState.DISCONNECTED) {
      throw new Error('Transport already started');
    }

    return this.connect();
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.state = ConnectionState.CONNECTING;

      try {
        // Use native WebSocket (works in browser and modern Node.js)
        this.socket = new WebSocket(this.config.url);

        this.socket.onopen = () => {
          this.state = ConnectionState.CONNECTED;
          this.reconnectAttempts = 0;
          // Client ID will be assigned by server via control message
          this.handlers.onConnect?.('local');
          resolve();
        };

        this.socket.onmessage = (event) => {
          try {
            const data = typeof event.data === 'string' 
              ? event.data 
              : event.data.toString();
            this.handlers.onMessage?.('local', data);
          } catch (error) {
            this.handlers.onError?.('local', error as Error);
          }
        };

        this.socket.onclose = (event) => {
          this.state = ConnectionState.DISCONNECTED;
          this.handlers.onDisconnect?.('local', event.reason);

          if (this.config.autoReconnect && this.shouldReconnect()) {
            this.scheduleReconnect();
          }
        };

        this.socket.onerror = (event) => {
          const error = new Error('WebSocket error');
          this.handlers.onError?.('local', error);
          
          if (this.state === ConnectionState.CONNECTING) {
            reject(error);
          }
        };
      } catch (error) {
        this.state = ConnectionState.DISCONNECTED;
        reject(error);
      }
    });
  }

  async stop(): Promise<void> {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.socket) {
      this.socket.close(1000, 'Client disconnecting');
      this.socket = null;
    }

    this.state = ConnectionState.DISCONNECTED;
    this.clientId = null;
  }

  send(_clientId: string, data: string): void {
    // Client transport ignores clientId - always sends to server
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(data);
    }
  }

  broadcast(data: string): void {
    // On client, broadcast is same as send (only connected to server)
    this.send('server', data);
  }

  getState(): ConnectionState {
    return this.state;
  }

  getConnectedClients(): string[] {
    // Client is only connected to server
    return this.state === ConnectionState.CONNECTED ? ['server'] : [];
  }

  isClientConnected(_clientId: string): boolean {
    return this.state === ConnectionState.CONNECTED;
  }

  setHandlers(handlers: TransportEventHandlers): void {
    this.handlers = handlers;
  }

  getClientId(): string | null {
    return this.clientId;
  }

  /**
   * Set the client ID (called when server assigns one)
   */
  setClientId(clientId: string): void {
    this.clientId = clientId;
  }

  shouldReconnect(): boolean {
    if (!this.config.autoReconnect) return false;
    if (this.config.maxReconnectAttempts === 0) return true;
    return this.reconnectAttempts < (this.config.maxReconnectAttempts ?? 5);
  }

  scheduleReconnect(): void {
    this.state = ConnectionState.RECONNECTING;
    this.reconnectAttempts++;

    const delay = this.config.reconnectDelay ?? 1000;
    this.reconnectTimeout = setTimeout(() => {
      this.connect().catch(() => {
        // Connection failed, will trigger onclose which may reschedule
      });
    }, delay);
  }

  /**
   * Builder for WebSocketClientTransport
   */
  static Builder = class {
    url: string = '';
    autoReconnect = false;
    reconnectDelay = 1000;
    maxReconnectAttempts = 5;
    handlers: TransportEventHandlers = {};

    static create(): InstanceType<typeof WebSocketClientTransport.Builder> {
      return new WebSocketClientTransport.Builder();
    }

    withUrl(url: string): this {
      this.url = url;
      return this;
    }

    withAutoReconnect(enabled: boolean): this {
      this.autoReconnect = enabled;
      return this;
    }

    withReconnectDelay(delayMs: number): this {
      this.reconnectDelay = delayMs;
      return this;
    }

    withMaxReconnectAttempts(attempts: number): this {
      this.maxReconnectAttempts = attempts;
      return this;
    }

    withHandlers(handlers: TransportEventHandlers): this {
      this.handlers = handlers;
      return this;
    }

    build(): WebSocketClientTransport {
      if (!this.url) {
        throw new Error('WebSocket URL is required');
      }
      return new WebSocketClientTransport({
        url: this.url,
        autoReconnect: this.autoReconnect,
        reconnectDelay: this.reconnectDelay,
        maxReconnectAttempts: this.maxReconnectAttempts,
        handlers: this.handlers,
      });
    }
  };
}

