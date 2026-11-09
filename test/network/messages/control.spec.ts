import 'reflect-metadata';
import { expect } from 'chai';
import { JoinRequest, JoinResponse, Leave, Heartbeat, HeartbeatAck } from '@src/network/messages/control';
import { MessageFactory } from '@src/network/messages/factory';
import { MessageRegistry } from '@src/network/messages/decorators';
import { ChannelType, PROTOCOL_VERSION } from '@src/network/messages/types';

describe('Control Messages', () => {
  describe('JoinRequest', () => {
    it('should be registered with CONTROL channel', () => {
      const metadata = MessageRegistry.getByType('JoinRequest');
      expect(metadata).to.not.be.undefined;
      expect(metadata?.channel).to.equal(ChannelType.CONTROL);
    });

    it('should build correctly', () => {
      const request = JoinRequest.Builder.create()
        .withPlayerName('TestPlayer')
        .withProtocolVersion(1)
        .build();

      expect(request.type).to.equal('join_request');
      expect(request.playerName).to.equal('TestPlayer');
      expect(request.protocolVersion).to.equal(1);
    });

    it('should use default protocol version', () => {
      const request = new JoinRequest('Player');
      expect(request.protocolVersion).to.equal(PROTOCOL_VERSION);
    });

    it('should wrap correctly with factory', () => {
      const factory = new MessageFactory();
      const request = JoinRequest.Builder.create()
        .withPlayerName('Bob')
        .build();

      const envelope = factory.wrap(request);

      expect(envelope.channel).to.equal(ChannelType.CONTROL);
      expect(envelope.payload.type).to.equal('join_request');
      expect(envelope.payload.playerName).to.equal('Bob');
    });

    it('should use send() shorthand', () => {
      const factory = new MessageFactory();
      const envelope = JoinRequest.Builder.create()
        .withPlayerName('Alice')
        .send(factory);

      expect(envelope.channel).to.equal(ChannelType.CONTROL);
      expect(envelope.payload.playerName).to.equal('Alice');
    });
  });

  describe('JoinResponse', () => {
    it('should be registered with CONTROL channel', () => {
      const metadata = MessageRegistry.getByType('JoinResponse');
      expect(metadata?.channel).to.equal(ChannelType.CONTROL);
    });

    it('should build success response', () => {
      const response = JoinResponse.Builder.create()
        .withSuccess(true)
        .withClientId('client-123')
        .build();

      expect(response.type).to.equal('join_response');
      expect(response.success).to.be.true;
      expect(response.clientId).to.equal('client-123');
    });

    it('should build failure response', () => {
      const response = JoinResponse.Builder.create()
        .withSuccess(false)
        .withReason('Server full')
        .build();

      expect(response.success).to.be.false;
      expect(response.reason).to.equal('Server full');
    });
  });

  describe('Leave', () => {
    it('should build with reason', () => {
      const leave = Leave.Builder.create()
        .withReason('User disconnected')
        .build();

      expect(leave.type).to.equal('leave');
      expect(leave.reason).to.equal('User disconnected');
    });
  });

  describe('Heartbeat', () => {
    it('should build with client time', () => {
      const time = Date.now();
      const heartbeat = Heartbeat.Builder.create()
        .withClientTime(time)
        .build();

      expect(heartbeat.type).to.equal('heartbeat');
      expect(heartbeat.clientTime).to.equal(time);
    });
  });

  describe('HeartbeatAck', () => {
    it('should build with both times', () => {
      const heartbeatAck = HeartbeatAck.Builder.create()
        .withClientTime(1000)
        .withServerTime(1050)
        .build();

      expect(heartbeatAck.type).to.equal('heartbeat_ack');
      expect(heartbeatAck.clientTime).to.equal(1000);
      expect(heartbeatAck.serverTime).to.equal(1050);
    });
  });
});

describe('Control Message JSON Serialization', () => {
  it('should serialize JoinRequest to valid JSON', () => {
    const factory = new MessageFactory();
    const envelope = JoinRequest.Builder.create()
      .withPlayerName('TestPlayer')
      .send(factory);

    const json = JSON.stringify(envelope);
    const parsed = JSON.parse(json);

    expect(parsed.channel).to.equal('control');
    expect(parsed.payload.type).to.equal('join_request');
    expect(parsed.payload.playerName).to.equal('TestPlayer');
  });

  it('should serialize JoinResponse to valid JSON', () => {
    const factory = new MessageFactory();
    const envelope = factory.wrap(
      JoinResponse.Builder.create()
        .withSuccess(true)
        .withClientId('client-abc')
        .build()
    );

    const json = JSON.stringify(envelope);
    const parsed = JSON.parse(json);

    expect(parsed.channel).to.equal('control');
    expect(parsed.payload.type).to.equal('join_response');
    expect(parsed.payload.success).to.be.true;
    expect(parsed.payload.clientId).to.equal('client-abc');
  });
});

