import { IMessageHandler } from '../types';
import { ControlHandlerContext } from './types';
import { HandlerFor } from '../decorators';
import { Leave } from '../../messages/control';
import { LeavePayload } from '../../messages/types';

/**
 * Handler for leave messages.
 * Stops heartbeat monitoring and notifies callback.
 */
@HandlerFor(Leave)
export class LeaveHandler implements IMessageHandler<LeavePayload> {
  handle(
    clientId: string,
    payload: LeavePayload,
    context: ControlHandlerContext
  ): void {
    const { stopHeartbeat, onLeave } = context;
    
    stopHeartbeat(clientId);
    onLeave?.(clientId, payload.reason);
  }
}

