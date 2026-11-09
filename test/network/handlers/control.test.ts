import { expect } from 'chai';
import { MessageHandlerRegistry } from '@src/network/handlers/registry';
import {
  JoinRequestHandler,
  HeartbeatHandler,
  LeaveHandler,
  ControlHandlerContext,
} from '@src/network/handlers/control';
import { MessageFactory } from '@src/network/messages/factory';
import { JoinRequestPayload, HeartbeatPayload, LeavePayload, PROTOCOL_VERSION } from '@src/network/messages/types';

// Import to trigger decorator registration
import '../../../src/network/handlers/control';

describe('Control Channel Handlers', () => {
  let messages: MessageFactory;
  let sentMessages: Array<{ clientId: string; data: string }>;
  let baseContext: ControlHandlerContext;

  beforeEach(() => {
    messages = new MessageFactory();
    sentMessages = [];

    baseContext = {
      messages,
      send: (clientId: string, data: string) => {
        sentMessages.push({ clientId, data });
      },
      environment: 'development',
      protocolVersion: PROTOCOL_VERSION,
      startHeartbeat: () => {},
      stopHeartbeat: () => {},
      updateHeartbeatTime: () => {},
    };
  });

  describe('Handler Registration', () => {
    it('should register JoinRequestHandler for join_request', () => {
      expect(MessageHandlerRegistry.hasHandler('join_request')).to.be.true;
    });

    it('should register HeartbeatHandler for heartbeat', () => {
      expect(MessageHandlerRegistry.hasHandler('heartbeat')).to.be.true;
    });

    it('should register LeaveHandler for leave', () => {
      expect(MessageHandlerRegistry.hasHandler('leave')).to.be.true;
    });
  });

  describe('JoinRequestHandler', () => {
    const handler = new JoinRequestHandler();

    it('should approve join request with valid protocol version', async () => {
      const payload: JoinRequestPayload = {
        type: 'join_request',
        playerName: 'TestPlayer',
        protocolVersion: PROTOCOL_VERSION,
      };

      let heartbeatStarted = false;
      let joinApprovedCalled = false;

      const context: ControlHandlerContext = {
        ...baseContext,
        startHeartbeat: () => { heartbeatStarted = true; },
        onJoinApproved: () => { joinApprovedCalled = true; },
      };

      const result = await handler.handle('client-1', payload, context);

      expect(result.approved).to.be.true;
      expect(heartbeatStarted).to.be.true;
      expect(joinApprovedCalled).to.be.true;

      // Should have sent join_response
      expect(sentMessages.length).to.equal(1);
      const response = JSON.parse(sentMessages[0].data);
      expect(response.payload.type).to.equal('join_response');
      expect(response.payload.success).to.be.true;
      expect(response.payload.clientId).to.equal('client-1');
    });

    it('should reject join request with invalid protocol version', async () => {
      const payload: JoinRequestPayload = {
        type: 'join_request',
        playerName: 'TestPlayer',
        protocolVersion: 999, // Invalid version
      };

      const result = await handler.handle('client-1', payload, baseContext);

      expect(result.approved).to.be.false;
      expect(result.reason).to.include('Protocol version mismatch');

      const response = JSON.parse(sentMessages[0].data);
      expect(response.payload.success).to.be.false;
    });

    it('should respect onJoinRequest callback approval', async () => {
      const payload: JoinRequestPayload = {
        type: 'join_request',
        playerName: 'BannedPlayer',
        protocolVersion: PROTOCOL_VERSION,
      };

      const context: ControlHandlerContext = {
        ...baseContext,
        onJoinRequest: (_clientId, playerName) => {
          return playerName !== 'BannedPlayer';
        },
      };

      const result = await handler.handle('client-1', payload, context);

      expect(result.approved).to.be.false;
    });

    it('should support async onJoinRequest callback', async () => {
      const payload: JoinRequestPayload = {
        type: 'join_request',
        playerName: 'AsyncPlayer',
        protocolVersion: PROTOCOL_VERSION,
      };

      const context: ControlHandlerContext = {
        ...baseContext,
        onJoinRequest: async () => {
          await new Promise(resolve => setTimeout(resolve, 10));
          return true;
        },
      };

      const result = await handler.handle('client-1', payload, context);

      expect(result.approved).to.be.true;
    });
  });

  describe('HeartbeatHandler', () => {
    const handler = new HeartbeatHandler();

    it('should send heartbeat ack with RTT', () => {
      const clientTime = Date.now() - 50; // Simulate 50ms latency
      const payload: HeartbeatPayload = {
        type: 'heartbeat',
        clientTime,
      };

      let reportedRtt: number | undefined;
      let updatedTime: number | undefined;

      const context: ControlHandlerContext = {
        ...baseContext,
        onHeartbeat: (_clientId, rtt) => { reportedRtt = rtt; },
        updateHeartbeatTime: (_clientId, time) => { updatedTime = time; },
      };

      handler.handle('client-1', payload, context);

      // Should have called onHeartbeat with RTT
      expect(reportedRtt).to.be.a('number');
      expect(reportedRtt!).to.be.at.least(50);

      // Should have updated heartbeat time
      expect(updatedTime).to.be.a('number');

      // Should have sent ack
      expect(sentMessages.length).to.equal(1);
      const ack = JSON.parse(sentMessages[0].data);
      expect(ack.payload.type).to.equal('heartbeat_ack');
      expect(ack.payload.clientTime).to.equal(clientTime);
      expect(ack.payload.serverTime).to.be.a('number');
    });
  });

  describe('LeaveHandler', () => {
    const handler = new LeaveHandler();

    it('should stop heartbeat and call onLeave', () => {
      const payload: LeavePayload = {
        type: 'leave',
        reason: 'User quit',
      };

      let heartbeatStopped = false;
      let leaveReason: string | undefined;

      const context: ControlHandlerContext = {
        ...baseContext,
        stopHeartbeat: () => { heartbeatStopped = true; },
        onLeave: (_clientId, reason) => { leaveReason = reason; },
      };

      handler.handle('client-1', payload, context);

      expect(heartbeatStopped).to.be.true;
      expect(leaveReason).to.equal('User quit');
    });

    it('should handle leave without reason', () => {
      const payload: LeavePayload = {
        type: 'leave',
      };

      let heartbeatStopped = false;
      let leaveCalled = false;

      const context: ControlHandlerContext = {
        ...baseContext,
        stopHeartbeat: () => { heartbeatStopped = true; },
        onLeave: () => { leaveCalled = true; },
      };

      handler.handle('client-1', payload, context);

      expect(heartbeatStopped).to.be.true;
      expect(leaveCalled).to.be.true;
    });
  });
});

