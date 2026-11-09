import { Message, MessageField, MessageBuilder } from './decorators';
import { ChannelType } from './types';
import { MessageFactory } from './factory';

// ============================================
// Mutator Request (client -> server)
// ============================================

@Message(ChannelType.MUTATOR)
export class MutatorRequest {
  @MessageField()
  readonly type = 'mutator_request' as const;

  @MessageField()
  entityId: string;

  @MessageField()
  componentType: string;

  @MessageField()
  mutator: string;

  @MessageField()
  args: unknown[];

  @MessageField()
  clientTick: number;

  constructor(
    entityId: string,
    componentType: string,
    mutator: string,
    args: unknown[],
    clientTick: number
  ) {
    this.entityId = entityId;
    this.componentType = componentType;
    this.mutator = mutator;
    this.args = args;
    this.clientTick = clientTick;
  }

  static Builder = class implements MessageBuilder<MutatorRequest> {
    entityId = '';
    componentType = '';
    mutator = '';
    args: unknown[] = [];
    clientTick = 0;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withEntityId(data.entityId as string)
        .withComponentType(data.componentType as string)
        .withMutator(data.mutator as string)
        .withArgs(data.args as unknown[])
        .withClientTick(data.clientTick as number);
    }

    withEntityId(id: string): this {
      this.entityId = id;
      return this;
    }

    withComponentType(type: string): this {
      this.componentType = type;
      return this;
    }

    withMutator(name: string): this {
      this.mutator = name;
      return this;
    }

    withArgs(args: unknown[]): this {
      this.args = args;
      return this;
    }

    withClientTick(tick: number): this {
      this.clientTick = tick;
      return this;
    }

    build(): MutatorRequest {
      return new MutatorRequest(
        this.entityId,
        this.componentType,
        this.mutator,
        this.args,
        this.clientTick
      );
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

// ============================================
// Mutator Response (server -> client)
// ============================================

@Message(ChannelType.MUTATOR)
export class MutatorResponse {
  @MessageField()
  readonly type = 'mutator_response' as const;

  @MessageField()
  success: boolean;

  @MessageField()
  clientTick: number;

  @MessageField()
  serverTick: number;

  @MessageField()
  reason?: string;

  constructor(
    success: boolean,
    clientTick: number,
    serverTick: number,
    reason?: string
  ) {
    this.success = success;
    this.clientTick = clientTick;
    this.serverTick = serverTick;
    this.reason = reason;
  }

  static Builder = class implements MessageBuilder<MutatorResponse> {
    success = false;
    clientTick = 0;
    serverTick = 0;
    reason?: string;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withSuccess(data.success as boolean)
        .withClientTick(data.clientTick as number)
        .withServerTick(data.serverTick as number)
        .withReason(data.reason as string | undefined);
    }

    withSuccess(success: boolean): this {
      this.success = success;
      return this;
    }

    withClientTick(tick: number): this {
      this.clientTick = tick;
      return this;
    }

    withServerTick(tick: number): this {
      this.serverTick = tick;
      return this;
    }

    withReason(reason?: string): this {
      this.reason = reason;
      return this;
    }

    build(): MutatorResponse {
      return new MutatorResponse(
        this.success,
        this.clientTick,
        this.serverTick,
        this.reason
      );
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

