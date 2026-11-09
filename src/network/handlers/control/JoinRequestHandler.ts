import { IMessageHandler } from '../types';
import { ControlHandlerContext, JoinRequestResult } from './types';
import { HandlerFor } from '../decorators';
import { JoinRequest, JoinResponse } from '../../messages/control';
import { JoinRequestPayload, PROTOCOL_VERSION } from '../../messages/types';

/**
 * Handler for join request messages.
 * Validates protocol version, calls approval callback, and sends response.
 */
@HandlerFor(JoinRequest)
export class JoinRequestHandler implements IMessageHandler<JoinRequestPayload, JoinRequestResult> {
  async handle(
    clientId: string,
    payload: JoinRequestPayload,
    context: ControlHandlerContext
  ): Promise<JoinRequestResult> {
    const { messages, send, onJoinRequest, onJoinApproved, startHeartbeat, protocolVersion } = context;

    // Check protocol version
    if (payload.protocolVersion !== protocolVersion) {
      const reason = `Protocol version mismatch: expected ${protocolVersion}, got ${payload.protocolVersion}`;
      this.sendResponse(send, messages, clientId, false, undefined, reason);
      return { approved: false, reason };
    }

    // Call application callback to approve/reject
    const approved = onJoinRequest 
      ? await onJoinRequest(clientId, payload.playerName)
      : true;

    if (approved) {
      // IMPORTANT: Send join response FIRST so client has its clientId
      // before receiving world state
      this.sendResponse(send, messages, clientId, true, clientId);
      startHeartbeat(clientId);
      
      // Now call post-approval callback (sends world state, etc.)
      onJoinApproved?.(clientId, payload.playerName);
      
      return { approved: true };
    } else {
      this.sendResponse(send, messages, clientId, false, undefined, 'Join request rejected');
      return { approved: false, reason: 'Join request rejected' };
    }
  }

  private sendResponse(
    send: (clientId: string, data: string) => void,
    messages: any,
    clientId: string,
    success: boolean,
    assignedClientId?: string,
    reason?: string
  ): void {
    const response = JoinResponse.Builder.create()
      .withSuccess(success)
      .withClientId(assignedClientId)
      .withReason(reason)
      .send(messages);
    send(clientId, JSON.stringify(response));
  }
}

