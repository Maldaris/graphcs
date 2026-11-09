import 'reflect-metadata';
import { expect } from 'chai';
import { MessageFactory } from '@src/network/messages/factory';
import { MessageRegistry } from '@src/network/messages/decorators';
import { JoinRequest, JoinResponse } from '@src/network/messages/control';
import { WorldState, OperationBatch, NetworkOperationFactory } from '@src/network/messages/state';
import { MutatorRequest } from '@src/network/messages/mutator';
import { ServerEvent } from '@src/network/messages/event';
import { MessageEnvelope, ControlPayload, StatePayload, MutatorPayload, EventPayload } from '@src/network/messages/types';

describe('Wire Format Compatibility', () => {
  let factory: MessageFactory;

  beforeEach(() => {
    factory = new MessageFactory();
  });

  describe('All message classes should be registered', () => {
    const expectedMessages = [
      'JoinRequest',
      'JoinResponse',
      'Leave',
      'Heartbeat',
      'HeartbeatAck',
      'WorldState',
      'OperationBatch',
      'MutatorRequest',
      'MutatorResponse',
      'ServerEvent',
    ];

    for (const msgType of expectedMessages) {
      it(`${msgType} should be registered`, () => {
        expect(MessageRegistry.isRegistered(msgType)).to.be.true;
      });
    }
  });

  describe('Round-trip serialization', () => {
    it('JoinRequest should round-trip correctly', () => {
      const original = JoinRequest.Builder.create()
        .withPlayerName('TestPlayer')
        .withProtocolVersion(1)
        .build();

      const envelope = factory.wrap(original);
      const wire = JSON.stringify(envelope);
      const parsed = JSON.parse(wire) as MessageEnvelope<ControlPayload>;

      expect(parsed.channel).to.equal('control');
      expect(parsed.payload.type).to.equal('join_request');
      expect((parsed.payload as MessageEnvelope<JoinRequest>["payload"]).playerName).to.equal('TestPlayer');
      expect((parsed.payload as MessageEnvelope<JoinRequest>["payload"]).protocolVersion).to.equal(1);
    });

    it('JoinResponse should round-trip correctly', () => {
      const original = JoinResponse.Builder.create()
        .withSuccess(true)
        .withClientId('client-123')
        .build();

      const envelope = factory.wrap(original);
      const wire = JSON.stringify(envelope);
      const parsed = JSON.parse(wire) as MessageEnvelope<ControlPayload>;

      expect(parsed.channel).to.equal('control');
      expect(parsed.payload.type).to.equal('join_response');
      expect((parsed.payload as MessageEnvelope<JoinResponse>["payload"]).success).to.be.true;
      expect((parsed.payload as MessageEnvelope<JoinResponse>["payload"]).clientId).to.equal('client-123');
    });

    it('WorldState should round-trip correctly', () => {
      const original = WorldState.Builder.create()
        .withEntities([
          { id: 'entity-1', parentId: null, slotId: null, components: { TestComponent: { type: 'TestComponent', value: 42 } } }
        ])
        .withServerTick(100)
        .build();

      const envelope = factory.wrap(original);
      const wire = JSON.stringify(envelope);
      const parsed = JSON.parse(wire) as MessageEnvelope<StatePayload>;

      expect(parsed.channel).to.equal('state');
      expect(parsed.payload.type).to.equal('world_state');
      expect((parsed.payload as MessageEnvelope<WorldState>["payload"]).entities).to.have.length(1);
      expect((parsed.payload as MessageEnvelope<WorldState>["payload"]).serverTick).to.equal(100);
    });

    it('OperationBatch should round-trip correctly', () => {
      const original = OperationBatch.Builder.create()
        .withOperations([
          NetworkOperationFactory.setComponent('entity-1', { type: 'TestComponent', value: 42 }, 100),
          NetworkOperationFactory.deleteEntity('entity-2', 100),
        ])
        .withServerTick(100)
        .build();

      const envelope = factory.wrap(original);
      const wire = JSON.stringify(envelope);
      const parsed = JSON.parse(wire) as MessageEnvelope<StatePayload>;

      expect(parsed.channel).to.equal('state');
      expect(parsed.payload.type).to.equal('operation_batch');
      expect((parsed.payload as MessageEnvelope<OperationBatch>["payload"]).operations).to.have.length(2);
      expect((parsed.payload as MessageEnvelope<OperationBatch>["payload"]).operations[0].op).to.equal('set_component');
      expect((parsed.payload as MessageEnvelope<OperationBatch>["payload"]).operations[1].op).to.equal('delete_entity');
      expect((parsed.payload as MessageEnvelope<OperationBatch>["payload"]).serverTick).to.equal(100);
    });

    it('MutatorRequest should round-trip correctly', () => {
      const original = MutatorRequest.Builder.create()
        .withEntityId('entity-1')
        .withComponentType('VelocityComponent')
        .withMutator('setVelocity')
        .withArgs([100, 50])
        .withClientTick(42)
        .build();

      const envelope = factory.wrap(original);
      const wire = JSON.stringify(envelope);
      const parsed = JSON.parse(wire) as MessageEnvelope<MutatorPayload>;

      expect(parsed.channel).to.equal('mutator');
      expect(parsed.payload.type).to.equal('mutator_request');
      expect((parsed.payload as MessageEnvelope<MutatorRequest>["payload"]).entityId).to.equal('entity-1');
      expect((parsed.payload as MessageEnvelope<MutatorRequest>["payload"]).componentType).to.equal('VelocityComponent');
      expect((parsed.payload as MessageEnvelope<MutatorRequest>["payload"]).mutator).to.equal('setVelocity');
      expect((parsed.payload as MessageEnvelope<MutatorRequest>["payload"]).args).to.deep.equal([100, 50]);
    });

    it('ServerEvent should round-trip correctly', () => {
      const original = ServerEvent.Builder.create()
        .withEventType('collision')
        .withData({ damage: 10 })
        .withServerTick(50)
        .withSourceEntityId('entity-1')
        .withTargetEntityId('entity-2')
        .build();

      const envelope = factory.wrap(original);
      const wire = JSON.stringify(envelope);
      const parsed = JSON.parse(wire) as MessageEnvelope<EventPayload>;

      expect(parsed.channel).to.equal('event');
      expect((parsed.payload as MessageEnvelope<ServerEvent>["payload"]).type).to.equal('game_event');
      expect((parsed.payload as MessageEnvelope<ServerEvent>["payload"]).eventType).to.equal('collision');
      expect((parsed.payload as MessageEnvelope<ServerEvent>["payload"]).data).to.deep.equal({ damage: 10 });
    });
  });

  describe('Server-sent message parsing', () => {
    it('should parse a simulated server JoinResponse', () => {
      // Simulate what the server would send
      const serverResponse = JSON.stringify({
        channel: 'control',
        sequence: 0,
        timestamp: Date.now(),
        payload: {
          type: 'join_response',
          success: true,
          clientId: 'server-assigned-client-id'
        }
      });

      const parsed = JSON.parse(serverResponse) as MessageEnvelope<ControlPayload>;
      
      expect(parsed.channel).to.equal('control');
      expect(parsed.payload.type).to.equal('join_response');
      expect((parsed.payload as MessageEnvelope<JoinResponse>["payload"]).success).to.be.true;
      expect((parsed.payload as MessageEnvelope<JoinResponse>["payload"]).clientId).to.equal('server-assigned-client-id');
    });

    it('should parse a simulated server WorldState', () => {
      const serverResponse = JSON.stringify({
        channel: 'state',
        sequence: 1,
        timestamp: Date.now(),
        payload: {
          type: 'world_state',
          entities: [
            {
              id: 'player-1',
              parentId: null,
              components: {
                PositionComponent: { type: 'PositionComponent', x: 100, y: 200 }
              }
            }
          ],
          serverTick: 150
        }
      });

      const parsed = JSON.parse(serverResponse) as MessageEnvelope<StatePayload>;
      
      expect(parsed.channel).to.equal('state');
      expect(parsed.payload.type).to.equal('world_state');
      expect((parsed.payload as MessageEnvelope<WorldState>["payload"]).entities).to.have.length(1);
    });
  });

  describe('Client-sent message generation', () => {
    it('should generate correct JoinRequest for server', () => {
      const request = JoinRequest.Builder.create()
        .withPlayerName('BrowserPlayer')
        .send(factory);

      const wire = JSON.stringify(request);
      
      console.log('Client JoinRequest wire format:', wire);

      // Parse it as if we were the server
      const parsed = JSON.parse(wire);
      expect(parsed.channel).to.equal('control');
      expect(parsed.payload.type).to.equal('join_request');
      expect(parsed.payload.playerName).to.equal('BrowserPlayer');
    });

    it('should generate correct MutatorRequest for server', () => {
      const request = MutatorRequest.Builder.create()
        .withEntityId('my-player-entity')
        .withComponentType('VelocityComponent')
        .withMutator('setVelocity')
        .withArgs([200, 0])
        .withClientTick(10)
        .send(factory);

      const wire = JSON.stringify(request);
      
      console.log('Client MutatorRequest wire format:', wire);

      const parsed = JSON.parse(wire);
      expect(parsed.channel).to.equal('mutator');
      expect(parsed.payload.type).to.equal('mutator_request');
      expect(parsed.payload.entityId).to.equal('my-player-entity');
    });
  });
});

