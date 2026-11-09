import { IMessageHandler } from '../types';
import { ControlHandlerContext } from './types';
import { HandlerFor } from '../decorators';
import { Heartbeat, HeartbeatAck } from '../../messages/control';
import { HeartbeatPayload } from '../../messages/types';

/**
 * Handler for heartbeat messages.
 * Updates last heartbeat time, calculates RTT, and sends ack.
 */
@HandlerFor(Heartbeat)
export class HeartbeatHandler implements IMessageHandler<HeartbeatPayload> {
  handle(
    clientId: string,
    payload: HeartbeatPayload,
    context: ControlHandlerContext
  ): void {
    const { messages, send, onHeartbeat, updateHeartbeatTime } = context;
    
    const serverTime = Date.now();
    const rtt = serverTime - payload.clientTime;

    // Update channel's heartbeat tracking
    updateHeartbeatTime(clientId, serverTime);

    // Notify external callback
    onHeartbeat?.(clientId, rtt);

    // Send ack
    const ack = HeartbeatAck.Builder.create()
      .withClientTime(payload.clientTime)
      .withServerTime(serverTime)
      .send(messages);
    send(clientId, JSON.stringify(ack));
  }
}

