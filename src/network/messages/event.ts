import { Message, MessageField, MessageBuilder } from './decorators';
import { ChannelType } from './types';
import { MessageFactory } from './factory';

// ============================================
// Server→Client Event (network message)
// ============================================

@Message(ChannelType.EVENT)
export class ServerEvent {
  @MessageField()
  readonly type = 'game_event' as const; // Keep wire format for compatibility

  @MessageField()
  eventType: string;

  @MessageField()
  sourceEntityId?: string;

  @MessageField()
  targetEntityId?: string;

  @MessageField()
  data: Record<string, unknown>;

  @MessageField()
  serverTick: number;

  constructor(
    eventType: string,
    data: Record<string, unknown>,
    serverTick: number,
    sourceEntityId?: string,
    targetEntityId?: string
  ) {
    this.eventType = eventType;
    this.data = data;
    this.serverTick = serverTick;
    this.sourceEntityId = sourceEntityId;
    this.targetEntityId = targetEntityId;
  }

  static Builder = class implements MessageBuilder<ServerEvent> {
    eventType = '';
    data: Record<string, unknown> = {};
    serverTick = 0;
    sourceEntityId?: string;
    targetEntityId?: string;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withEventType(data.eventType as string)
        .withData(data.data as Record<string, unknown>)
        .withServerTick(data.serverTick as number)
        .withSourceEntityId(data.sourceEntityId as string | undefined)
        .withTargetEntityId(data.targetEntityId as string | undefined);
    }

    withEventType(type: string): this {
      this.eventType = type;
      return this;
    }

    withData(data: Record<string, unknown>): this {
      this.data = data;
      return this;
    }

    withServerTick(tick: number): this {
      this.serverTick = tick;
      return this;
    }

    withSourceEntityId(id?: string): this {
      this.sourceEntityId = id;
      return this;
    }

    withTargetEntityId(id?: string): this {
      this.targetEntityId = id;
      return this;
    }

    build(): ServerEvent {
      return new ServerEvent(
        this.eventType,
        this.data,
        this.serverTick,
        this.sourceEntityId,
        this.targetEntityId
      );
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

// ============================================
// Client→Server Event Request
// ============================================

@Message(ChannelType.EVENT)
export class ClientEvent {
  @MessageField()
  readonly type = 'client_event' as const;

  @MessageField()
  eventType: string;

  @MessageField()
  targetEntityId?: string;

  @MessageField()
  data: Record<string, unknown>;

  @MessageField()
  clientTick: number;

  constructor(
    eventType: string,
    data: Record<string, unknown>,
    clientTick: number,
    targetEntityId?: string
  ) {
    this.eventType = eventType;
    this.data = data;
    this.clientTick = clientTick;
    this.targetEntityId = targetEntityId;
  }

  static Builder = class implements MessageBuilder<ClientEvent> {
    eventType = '';
    targetEntityId?: string;
    data: Record<string, unknown> = {};
    clientTick = 0;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withEventType(data.eventType as string)
        .withTargetEntityId(data.targetEntityId as string | undefined)
        .withData(data.data as Record<string, unknown>)
        .withClientTick(data.clientTick as number);
    }

    withEventType(type: string): this {
      this.eventType = type;
      return this;
    }

    withTargetEntityId(id?: string): this {
      this.targetEntityId = id;
      return this;
    }

    withData(data: Record<string, unknown>): this {
      this.data = data;
      return this;
    }

    withClientTick(tick: number): this {
      this.clientTick = tick;
      return this;
    }

    build(): ClientEvent {
      return new ClientEvent(
        this.eventType,
        this.data,
        this.clientTick,
        this.targetEntityId
      );
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

