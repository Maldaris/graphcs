import { Message, MessageField, MessageBuilder } from './decorators';
import { ChannelType, PROTOCOL_VERSION } from './types';
import { MessageFactory } from './factory';

// ============================================
// Join Request
// ============================================

@Message(ChannelType.CONTROL)
export class JoinRequest {
  @MessageField()
  readonly type = 'join_request' as const;

  @MessageField()
  playerName: string;

  @MessageField()
  protocolVersion: number;

  constructor(playerName: string, protocolVersion: number = PROTOCOL_VERSION) {
    this.playerName = playerName;
    this.protocolVersion = protocolVersion;
  }

  static Builder = class implements MessageBuilder<JoinRequest> {
    playerName = '';
    protocolVersion = PROTOCOL_VERSION;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withPlayerName(data.playerName as string)
        .withProtocolVersion(data.protocolVersion as number);
    }

    withPlayerName(name: string): this {
      this.playerName = name;
      return this;
    }

    withProtocolVersion(version: number): this {
      this.protocolVersion = version;
      return this;
    }

    build(): JoinRequest {
      return new JoinRequest(this.playerName, this.protocolVersion);
    }

    /**
     * Build and wrap in envelope
     */
    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

// ============================================
// Join Response
// ============================================

@Message(ChannelType.CONTROL)
export class JoinResponse {
  @MessageField()
  readonly type = 'join_response' as const;

  @MessageField()
  success: boolean;

  @MessageField()
  clientId?: string;

  @MessageField()
  reason?: string;

  constructor(success: boolean, clientId?: string, reason?: string) {
    this.success = success;
    this.clientId = clientId;
    this.reason = reason;
  }

  static Builder = class implements MessageBuilder<JoinResponse> {
    success = false;
    clientId?: string;
    reason?: string;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withSuccess(data.success as boolean)
        .withClientId(data.clientId as string | undefined)
        .withReason(data.reason as string | undefined);
    }

    withSuccess(success: boolean): this {
      this.success = success;
      return this;
    }

    withClientId(clientId?: string): this {
      this.clientId = clientId;
      return this;
    }

    withReason(reason?: string): this {
      this.reason = reason;
      return this;
    }

    build(): JoinResponse {
      return new JoinResponse(this.success, this.clientId, this.reason);
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

// ============================================
// Leave
// ============================================

@Message(ChannelType.CONTROL)
export class Leave {
  @MessageField()
  readonly type = 'leave' as const;

  @MessageField()
  reason?: string;

  constructor(reason?: string) {
    this.reason = reason;
  }

  static Builder = class implements MessageBuilder<Leave> {
    reason?: string;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create().withReason(data.reason as string | undefined);
    }

    withReason(reason?: string): this {
      this.reason = reason;
      return this;
    }

    build(): Leave {
      return new Leave(this.reason);
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

// ============================================
// Heartbeat
// ============================================

@Message(ChannelType.CONTROL)
export class Heartbeat {
  @MessageField()
  readonly type = 'heartbeat' as const;

  @MessageField()
  clientTime: number;

  constructor(clientTime: number) {
    this.clientTime = clientTime;
  }

  static Builder = class implements MessageBuilder<Heartbeat> {
    clientTime = 0;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create().withClientTime(data.clientTime as number);
    }

    withClientTime(time: number): this {
      this.clientTime = time;
      return this;
    }

    build(): Heartbeat {
      return new Heartbeat(this.clientTime);
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

// ============================================
// Heartbeat Ack
// ============================================

@Message(ChannelType.CONTROL)
export class HeartbeatAck {
  @MessageField()
  readonly type = 'heartbeat_ack' as const;

  @MessageField()
  clientTime: number;

  @MessageField()
  serverTime: number;

  constructor(clientTime: number, serverTime: number) {
    this.clientTime = clientTime;
    this.serverTime = serverTime;
  }

  static Builder = class implements MessageBuilder<HeartbeatAck> {
    clientTime = 0;
    serverTime = 0;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withClientTime(data.clientTime as number)
        .withServerTime(data.serverTime as number);
    }

    withClientTime(time: number): this {
      this.clientTime = time;
      return this;
    }

    withServerTime(time: number): this {
      this.serverTime = time;
      return this;
    }

    build(): HeartbeatAck {
      return new HeartbeatAck(this.clientTime, this.serverTime);
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

