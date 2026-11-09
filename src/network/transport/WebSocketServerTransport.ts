import { WebSocketServer, WebSocket, RawData } from 'ws';
import { IncomingMessage, Server as HttpServer } from 'http';
import { v4 as uuidv4 } from 'uuid';
import {
  ServerTransport,
  ConnectionState,
  TransportEventHandlers,
} from './Transport';

/**
 * Configuration for WebSocket server transport
 */
export type WebSocketServerConfig = {
  /** Port to listen on (ignored if httpServer is provided) */
  port?: number;
  /** Existing HTTP server to attach to */
  httpServer?: HttpServer;
  /** Optional path for WebSocket endpoint */
  path?: string;
  /** Event handlers */
  handlers?: TransportEventHandlers;
};

/**
 * WebSocket-based server transport implementation.
 * 
 * Can either create its own server on a port, or attach to an existing HTTP server:
 * 
 * @example
 * ```typescript
 * // Option 1: Standalone WebSocket server
 * const transport = WebSocketServerTransport.Builder.create()
 *   .withPort(3001)
 *   .build();
 * 
 * // Option 2: Attach to existing Express/HTTP server
 * const httpServer = createServer(expressApp);
 * const transport = WebSocketServerTransport.Builder.create()
 *   .withHttpServer(httpServer)
 *   .build();
 * ```
 */
export class WebSocketServerTransport implements ServerTransport {
  wss: WebSocketServer | null = null;
  clients = new Map<string, WebSocket>();
  state: ConnectionState = ConnectionState.DISCONNECTED;
  handlers: TransportEventHandlers = {};
  config: WebSocketServerConfig;
  ownsServer: boolean;

  constructor(config: WebSocketServerConfig) {
    this.config = config;
    this.ownsServer = !config.httpServer;
    if (config.handlers) {
      this.handlers = config.handlers;
    }
  }

  async start(): Promise<void> {
    if (this.state !== ConnectionState.DISCONNECTED) {
      throw new Error('Transport already started');
    }

    this.state = ConnectionState.CONNECTING;

    return new Promise((resolve, reject) => {
      try {
        if (this.config.httpServer) {
          // Attach to existing HTTP server
          this.wss = new WebSocketServer({
            server: this.config.httpServer,
            path: this.config.path,
          });
          
          this.wss.on('connection', (socket: WebSocket, request: IncomingMessage) => {
            this.handleConnection(socket, request);
          });

          this.wss.on('error', (error) => {
            this.handlers.onError?.('server', error);
          });

          // Already listening via httpServer
          this.state = ConnectionState.CONNECTED;
          resolve();
        } else {
          // Create standalone WebSocket server
          this.wss = new WebSocketServer({
            port: this.config.port ?? 3000,
            path: this.config.path,
          });

          this.wss.on('connection', (socket: WebSocket, request: IncomingMessage) => {
            this.handleConnection(socket, request);
          });

          this.wss.on('listening', () => {
            this.state = ConnectionState.CONNECTED;
            resolve();
          });

          this.wss.on('error', (error) => {
            if (this.state === ConnectionState.CONNECTING) {
              this.state = ConnectionState.DISCONNECTED;
              reject(error);
            }
          });
        }
      } catch (error) {
        this.state = ConnectionState.DISCONNECTED;
        reject(error);
      }
    });
  }

  async stop(): Promise<void> {
    if (!this.wss) {
      return;
    }

    // Close all client connections
    for (const [clientId, socket] of this.clients) {
      socket.close(1000, 'Server shutting down');
      this.handlers.onDisconnect?.(clientId, 'Server shutting down');
    }
    this.clients.clear();

    // Close the server (only if we own it)
    return new Promise((resolve) => {
      if (this.ownsServer) {
        this.wss!.close(() => {
          this.wss = null;
          this.state = ConnectionState.DISCONNECTED;
          resolve();
        });
      } else {
        // Don't close the underlying HTTP server, just the WebSocket layer
        this.wss = null;
        this.state = ConnectionState.DISCONNECTED;
        resolve();
      }
    });
  }

  send(clientId: string, data: string): void {
    const socket = this.clients.get(clientId);
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(data);
    }
  }

  broadcast(data: string): void {
    for (const socket of this.clients.values()) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(data);
      }
    }
  }

  getState(): ConnectionState {
    return this.state;
  }

  getConnectedClients(): string[] {
    return Array.from(this.clients.keys());
  }

  isClientConnected(clientId: string): boolean {
    const socket = this.clients.get(clientId);
    return socket !== undefined && socket.readyState === WebSocket.OPEN;
  }

  setHandlers(handlers: TransportEventHandlers): void {
    this.handlers = handlers;
  }

  disconnectClient(clientId: string, reason?: string): void {
    const socket = this.clients.get(clientId);
    if (socket) {
      socket.close(1000, reason || 'Disconnected by server');
    }
  }

  handleConnection(socket: WebSocket, _request: IncomingMessage): void {
    const clientId = uuidv4();
    this.clients.set(clientId, socket);

    socket.on('message', (data: RawData) => {
      try {
        const message = data.toString();
        this.handlers.onMessage?.(clientId, message);
      } catch (error) {
        this.handlers.onError?.(clientId, error as Error);
      }
    });

    socket.on('close', () => {
      this.clients.delete(clientId);
      this.handlers.onDisconnect?.(clientId);
    });

    socket.on('error', (error) => {
      this.handlers.onError?.(clientId, error);
    });

    // Notify of new connection
    this.handlers.onConnect?.(clientId);
  }

  /**
   * Builder for WebSocketServerTransport
   */
  static Builder = class {
    port?: number;
    httpServer?: HttpServer;
    path?: string;
    handlers: TransportEventHandlers = {};

    static create(): InstanceType<typeof WebSocketServerTransport.Builder> {
      return new WebSocketServerTransport.Builder();
    }

    withPort(port: number): this {
      this.port = port;
      return this;
    }

    withHttpServer(server: HttpServer): this {
      this.httpServer = server;
      return this;
    }

    withPath(path: string): this {
      this.path = path;
      return this;
    }

    withHandlers(handlers: TransportEventHandlers): this {
      this.handlers = handlers;
      return this;
    }

    build(): WebSocketServerTransport {
      if (!this.httpServer && !this.port) {
        throw new Error('Either httpServer or port must be specified');
      }
      return new WebSocketServerTransport({
        port: this.port,
        httpServer: this.httpServer,
        path: this.path,
        handlers: this.handlers,
      });
    }
  };
}
