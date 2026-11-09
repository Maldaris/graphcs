import 'reflect-metadata';
import { expect } from 'chai';
import { createServer, Server as HttpServer } from 'http';
import { World, Entity, BaseComponent, DirtyFlag } from '../../../src';
import { Networked, NetworkField, DeserializedData, AutoserdesBuilder } from '@src/serialization';
import { NetworkHost } from '@src/network/NetworkHost';
import { NetworkClient } from '@src/network/NetworkClient';
import { WebSocketServerTransport } from '@src/network/transport/WebSocketServerTransport';
import {
  ClientConnectEvent,
  ClientJoinEvent,
  ClientDisconnectEvent,
  ConnectEvent,
  JoinAcceptedEvent,
  WorldStateEvent,
} from '@src/network/events/events';

// Test component
@Networked()
class TestComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;

  @NetworkField()
  value: string;

  constructor(value: string = '') {
    super();
    this.value = value;
  }

  static Builder = class implements AutoserdesBuilder<TestComponent> {
    private _value = '';

    static create() { return new this(); }

    static fromData(data: DeserializedData) {
      return this.create().withValue(data.value as string);
    }

    withValue(v: string) { this._value = v; return this; }

    build() { return new TestComponent(this._value); }
  };
}

describe('Client-Server Integration', function() {
  this.timeout(10000);

  let httpServer: HttpServer;
  let host: NetworkHost;
  let client: NetworkClient;
  let world: World;
  let testPort: number;

  beforeEach(async () => {
    // Create world
    world = new World();

    // Find an available port
    testPort = 3100 + Math.floor(Math.random() * 900);

    // Create HTTP server
    httpServer = createServer();
    
    await new Promise<void>((resolve, reject) => {
      httpServer.on('error', reject);
      httpServer.listen(testPort, resolve);
    });

    // Create NetworkHost attached to HTTP server
    const transport = WebSocketServerTransport.Builder.create()
      .withHttpServer(httpServer)
      .build();

    host = new NetworkHost(
      transport,
      world,
      {
        port: testPort,
        syncRate: 20,
        heartbeatInterval: 0,
        clientTimeout: 15000,
        environment: 'development',
      }
    );

    host.setJoinRequestHandler(async () => true);

    await host.start();
  });

  afterEach(async () => {
    if (client) {
      try {
        await client.disconnect();
      } catch {}
    }
    if (host) {
      await host.stop();
    }
    if (httpServer) {
      await new Promise<void>(resolve => httpServer.close(() => resolve()));
    }
  });

  it('should connect client to server', async () => {
    let connected = false;

    client = NetworkClient.Builder.create()
      .withUrl(`ws://localhost:${testPort}`)
      .withAutoReconnect(false)
      .withHeartbeat(0)
      .build();

    client.on(ConnectEvent, () => {
      connected = true;
    });

    await client.connect();

    // Wait for connection
    await new Promise(resolve => setTimeout(resolve, 100));

    expect(connected).to.be.true;
  });

  it('should handle join request and response', async () => {
    let clientId: string | null = null;
    let hostReceivedJoin = false;
    let hostClientId: string | null = null;

    host.on(ClientJoinEvent, (e) => {
      hostReceivedJoin = true;
      hostClientId = e.clientId;
    });

    client = NetworkClient.Builder.create()
      .withUrl(`ws://localhost:${testPort}`)
      .withAutoReconnect(false)
      .withHeartbeat(0)
      .build();

    client.on(JoinAcceptedEvent, (e) => {
      clientId = e.clientId;
    });

    await client.connect();

    // Wait for connection
    await new Promise(resolve => setTimeout(resolve, 100));

    // Send join request
    client.join('TestPlayer');

    // Wait for join flow
    await new Promise(resolve => setTimeout(resolve, 200));

    expect(clientId).to.not.be.null;
    expect(hostReceivedJoin).to.be.true;
    expect(hostClientId).to.equal(clientId);
  });

  it('should send world state after join', async () => {
    let receivedWorldState = false;
    let receivedEntities: any[] = [];

    // Add an entity to the world
    const entity = new Entity();
    entity.addComponent(new TestComponent('test-value'));
    world.createEntity(entity);

    client = NetworkClient.Builder.create()
      .withUrl(`ws://localhost:${testPort}`)
      .withAutoReconnect(false)
      .withHeartbeat(0)
      .build();

    client.on(WorldStateEvent, (e) => {
      receivedWorldState = true;
      receivedEntities = e.entities;
    });

    await client.connect();
    await new Promise(resolve => setTimeout(resolve, 100));

    client.join('TestPlayer');

    // Wait for world state
    await new Promise(resolve => setTimeout(resolve, 300));

    expect(receivedWorldState).to.be.true;
    expect(receivedEntities.length).to.be.at.least(1);
  });

  it('should emit client:disconnect when client disconnects', async () => {
    let disconnected = false;

    client = NetworkClient.Builder.create()
      .withUrl(`ws://localhost:${testPort}`)
      .withAutoReconnect(false)
      .withHeartbeat(0)
      .build();

    await client.connect();
    await new Promise(resolve => setTimeout(resolve, 100));

    client.join('TestPlayer');
    await new Promise(resolve => setTimeout(resolve, 200));

    host.on(ClientDisconnectEvent, () => {
      disconnected = true;
    });

    await client.disconnect();
    await new Promise(resolve => setTimeout(resolve, 200));

    expect(disconnected).to.be.true;
  });
});

describe('Message Flow Debugging', () => {
  it('should show what messages look like on the wire', () => {
    const { MessageFactory } = require('../../../src/network/messages/factory');
    const { JoinRequest } = require('../../../src/network/messages/control');

    const factory = new MessageFactory();
    const request = JoinRequest.Builder.create()
      .withPlayerName('TestPlayer')
      .build();

    const envelope = factory.wrap(request);
    const wireFormat = JSON.stringify(envelope);

    console.log('Wire format for JoinRequest:');
    console.log(wireFormat);

    const parsed = JSON.parse(wireFormat);
    console.log('Parsed:');
    console.log(JSON.stringify(parsed, null, 2));

    expect(parsed.channel).to.equal('control');
    expect(parsed.payload.type).to.equal('join_request');
  });
});

