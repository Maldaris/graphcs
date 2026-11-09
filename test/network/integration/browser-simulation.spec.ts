import 'reflect-metadata';
import { expect } from 'chai';
import { createServer, Server as HttpServer } from 'http';
import { World, Entity, BaseComponent, DirtyFlag } from '../../../src';
import { Networked, NetworkField, DeserializedData, AutoserdesBuilder } from '@src/serialization';
import { NetworkHost } from '@src/network/NetworkHost';
import { NetworkClient } from '@src/network/NetworkClient';
import { WebSocketServerTransport } from '@src/network/transport/WebSocketServerTransport';
import { MessageFactory } from '@src/network/messages/factory';
import { MessageRegistry } from '@src/network/messages/decorators';
import { JoinRequest } from '@src/network/messages/control';
import { ChannelType } from '@src/network/messages/types';
import {
  ClientConnectEvent,
  ClientJoinEvent,
  ClientJoinRequestEvent,
  ConnectEvent,
  JoinAcceptedEvent,
  JoinRejectedEvent,
  WorldStateEvent,
} from '@src/network/events/events';

// Simulate what the browser does
describe('Browser Client Simulation', function() {
  this.timeout(10000);

  let httpServer: HttpServer;
  let host: NetworkHost;
  let world: World;
  let testPort: number;

  beforeEach(async () => {
    world = new World();
    testPort = 3200 + Math.floor(Math.random() * 800);

    httpServer = createServer();
    await new Promise<void>((resolve, reject) => {
      httpServer.on('error', reject);
      httpServer.listen(testPort, resolve);
    });

    const transport = WebSocketServerTransport.Builder.create()
      .withHttpServer(httpServer)
      .build();

    host = new NetworkHost(
      transport,
      world,
      {
        port: testPort,
        syncRate: 20,
        heartbeatInterval: 0, // Disable for test
        clientTimeout: 15000,
        environment: 'development',
      }
    );

    host.setJoinRequestHandler(async (clientId, playerName) => {
      console.log(`[Server] Join request from ${clientId}: ${playerName}`);
      return true;
    });

    // Add logging for client events - use event class references
    host.on(ClientConnectEvent, (e) => {
      console.log(`[Server] Client connected: ${e.clientId}`);
    });

    host.on(ClientJoinEvent, (e) => {
      console.log(`[Server] Client joined: ${e.clientId} as ${e.playerName}`);
    });

    await host.start();
  });

  afterEach(async () => {
    if (host) await host.stop();
    if (httpServer) await new Promise<void>(resolve => httpServer.close(() => resolve()));
  });

  it('should verify MessageRegistry is populated before sending', () => {
    console.log('[Test] Registered message types:', MessageRegistry.getAllTypes());
    expect(MessageRegistry.isRegistered('JoinRequest')).to.be.true;
    expect(MessageRegistry.isRegistered('JoinResponse')).to.be.true;
  });

  it('should send raw join request like browser would', async () => {
    // Create WebSocket directly like browser does
    const WebSocket = (await import('ws')).WebSocket;
    
    const receivedMessages: any[] = [];

    const ws = new WebSocket(`ws://localhost:${testPort}`);
    
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => {
        console.log('[Client] Connected');
        resolve();
      };
      ws.onerror = reject;
    });

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data.toString());
      console.log('[Client] Received:', JSON.stringify(data, null, 2));
      receivedMessages.push(data);
    };

    // Create and send join request exactly like browser would
    const factory = new MessageFactory();
    const joinRequest = JoinRequest.Builder.create()
      .withPlayerName('BrowserPlayer')
      .send(factory);

    const wireFormat = JSON.stringify(joinRequest);
    console.log('[Client] Sending:', wireFormat);
    
    ws.send(wireFormat);

    // Wait for responses
    await new Promise(resolve => setTimeout(resolve, 200));

    ws.close();

    // Should receive at least 2 messages: join_response and world_state
    expect(receivedMessages.length).to.be.at.least(2);
    
    // First message should be join_response (so client has its ID)
    const joinResponse = receivedMessages[0];
    expect(joinResponse.channel).to.equal('control');
    expect(joinResponse.payload.type).to.equal('join_response');
    expect(joinResponse.payload.success).to.be.true;
    
    // Second message should be world_state
    const worldState = receivedMessages[1];
    expect(worldState.channel).to.equal('state');
    expect(worldState.payload.type).to.equal('world_state');
  });

  it('should work with NetworkClient directly', async () => {
    let joinAccepted = false;
    let clientId: string | null = null;

    const client = NetworkClient.Builder.create()
      .withUrl(`ws://localhost:${testPort}`)
      .withAutoReconnect(false)
      .withHeartbeat(0)
      .build();

    client.on(ConnectEvent, () => {
      console.log('[NetworkClient] Connected');
    });

    client.on(JoinAcceptedEvent, (e) => {
      console.log('[NetworkClient] Join accepted:', e.clientId);
      joinAccepted = true;
      clientId = e.clientId;
    });

    client.on(JoinRejectedEvent, (e) => {
      console.log('[NetworkClient] Join rejected:', e.reason);
    });

    await client.connect();
    await new Promise(resolve => setTimeout(resolve, 100));

    console.log('[NetworkClient] Calling join()');
    client.join('TestPlayer');

    await new Promise(resolve => setTimeout(resolve, 300));

    await client.disconnect();

    expect(joinAccepted).to.be.true;
    expect(clientId).to.not.be.null;
  });
});

