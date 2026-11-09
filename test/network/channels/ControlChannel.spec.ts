import 'reflect-metadata';
import { expect } from 'chai';
import { ServerControlChannel, ClientControlChannel } from '@src/network/channels/ControlChannel';
import { MessageFactory } from '@src/network/messages/factory';
import { JoinRequest, JoinResponse, Heartbeat, HeartbeatAck } from '@src/network/messages/control';
import { ChannelType, MessageEnvelope, PROTOCOL_VERSION } from '@src/network/messages/types';

describe('ServerControlChannel', () => {
  let channel: ServerControlChannel;
  let factory: MessageFactory;
  let sentMessages: Array<{ clientId: string; data: string }>;

  beforeEach(() => {
    factory = new MessageFactory();
    sentMessages = [];

    channel = ServerControlChannel.Builder.create()
      .withMessageFactory(factory)
      .withHeartbeat(0) // Disable heartbeat for tests
      .withCallbacks({
        onJoinRequest: async (clientId, playerName) => {
          return playerName !== 'banned';
        },
      })
      .build();

    channel.setSendCallback((clientId, data) => {
      sentMessages.push({ clientId, data });
    });
  });

  describe('handleMessage', () => {
    it('should handle join_request and send join_response', async () => {
      const request = JoinRequest.Builder.create()
        .withPlayerName('TestPlayer')
        .withProtocolVersion(PROTOCOL_VERSION)
        .build();

      const envelope: MessageEnvelope<typeof request> = {
        channel: ChannelType.CONTROL,
        sequence: 0,
        timestamp: Date.now(),
        payload: request,
      };

      channel.handleMessage('client-1', envelope);

      // Wait for async handler
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(sentMessages).to.have.length(1);
      const response = JSON.parse(sentMessages[0].data);
      expect(response.channel).to.equal('control');
      expect(response.payload.type).to.equal('join_response');
      expect(response.payload.success).to.be.true;
      expect(response.payload.clientId).to.equal('client-1');
    });

    it('should reject banned player', async () => {
      const request = JoinRequest.Builder.create()
        .withPlayerName('banned')
        .withProtocolVersion(PROTOCOL_VERSION)
        .build();

      const envelope: MessageEnvelope<typeof request> = {
        channel: ChannelType.CONTROL,
        sequence: 0,
        timestamp: Date.now(),
        payload: request,
      };

      channel.handleMessage('client-1', envelope);

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(sentMessages).to.have.length(1);
      const response = JSON.parse(sentMessages[0].data);
      expect(response.payload.success).to.be.false;
    });

    it('should reject mismatched protocol version', async () => {
      const request = JoinRequest.Builder.create()
        .withPlayerName('Player')
        .withProtocolVersion(999) // Wrong version
        .build();

      const envelope: MessageEnvelope<typeof request> = {
        channel: ChannelType.CONTROL,
        sequence: 0,
        timestamp: Date.now(),
        payload: request,
      };

      channel.handleMessage('client-1', envelope);

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(sentMessages).to.have.length(1);
      const response = JSON.parse(sentMessages[0].data);
      expect(response.payload.success).to.be.false;
      expect(response.payload.reason).to.include('Protocol version mismatch');
    });

    it('should handle heartbeat and send ack', () => {
      const heartbeat = Heartbeat.Builder.create()
        .withClientTime(1000)
        .build();

      const envelope: MessageEnvelope<typeof heartbeat> = {
        channel: ChannelType.CONTROL,
        sequence: 0,
        timestamp: Date.now(),
        payload: heartbeat,
      };

      channel.handleMessage('client-1', envelope);

      expect(sentMessages).to.have.length(1);
      const ack = JSON.parse(sentMessages[0].data);
      expect(ack.payload.type).to.equal('heartbeat_ack');
      expect(ack.payload.clientTime).to.equal(1000);
      expect(ack.payload.serverTime).to.be.a('number');
    });
  });

  describe('canHandle', () => {
    it('should handle CONTROL channel messages', () => {
      const envelope = {
        channel: ChannelType.CONTROL,
        sequence: 0,
        timestamp: Date.now(),
        payload: { type: 'join_request' },
      };

      expect(channel.canHandle(envelope)).to.be.true;
    });

    it('should not handle other channel messages', () => {
      const envelope = {
        channel: ChannelType.STATE,
        sequence: 0,
        timestamp: Date.now(),
        payload: {},
      };

      expect(channel.canHandle(envelope)).to.be.false;
    });
  });
});

describe('ClientControlChannel', () => {
  let channel: ClientControlChannel;
  let factory: MessageFactory;
  let sentMessages: string[];
  let joinAccepted: string | null;
  let joinRejected: string | null;

  beforeEach(() => {
    factory = new MessageFactory();
    sentMessages = [];
    joinAccepted = null;
    joinRejected = null;

    channel = ClientControlChannel.Builder.create()
      .withMessageFactory(factory)
      .withHeartbeat(0)
      .withCallbacks({
        onJoinAccepted: (clientId) => { joinAccepted = clientId; },
        onJoinRejected: (reason) => { joinRejected = reason; },
      })
      .build();

    channel.setSendCallback((data) => {
      sentMessages.push(data);
    });
  });

  describe('sendJoinRequest', () => {
    it('should send join request with player name', () => {
      channel.sendJoinRequest('MyPlayer');

      expect(sentMessages).to.have.length(1);
      const envelope = JSON.parse(sentMessages[0]);
      expect(envelope.channel).to.equal('control');
      expect(envelope.payload.type).to.equal('join_request');
      expect(envelope.payload.playerName).to.equal('MyPlayer');
      expect(envelope.payload.protocolVersion).to.equal(PROTOCOL_VERSION);
    });
  });

  describe('handleMessage', () => {
    it('should call onJoinAccepted for successful response', () => {
      const response = JoinResponse.Builder.create()
        .withSuccess(true)
        .withClientId('client-123')
        .build();

      const envelope: MessageEnvelope<typeof response> = {
        channel: ChannelType.CONTROL,
        sequence: 0,
        timestamp: Date.now(),
        payload: response,
      };

      channel.handleMessage('server', envelope);

      expect(joinAccepted).to.equal('client-123');
      expect(joinRejected).to.be.null;
    });

    it('should call onJoinRejected for failed response', () => {
      const response = JoinResponse.Builder.create()
        .withSuccess(false)
        .withReason('Server full')
        .build();

      const envelope: MessageEnvelope<typeof response> = {
        channel: ChannelType.CONTROL,
        sequence: 0,
        timestamp: Date.now(),
        payload: response,
      };

      channel.handleMessage('server', envelope);

      expect(joinAccepted).to.be.null;
      expect(joinRejected).to.equal('Server full');
    });
  });
});

