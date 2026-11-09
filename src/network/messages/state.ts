import { Message, MessageField, MessageBuilder } from './decorators';
import { ChannelType, SerializedEntity } from './types';
import { MessageFactory } from './factory';

// Re-export operation types from operations.ts
export {
  OperationBatch,
  NetworkOperationFactory,
  isSetComponentOp,
  isRemoveComponentOp,
  isCreateEntityOp,
  isDeleteEntityOp,
  isMoveEntityOp,
} from './operations';
export type {
  NetworkOperation,
  SetComponentOperation,
  RemoveComponentOperation,
  CreateEntityOperation,
  DeleteEntityOperation,
  MoveEntityOperation,
} from './operations';

// ============================================
// World State (full snapshot for initial sync)
// ============================================

@Message(ChannelType.STATE)
export class WorldState {
  @MessageField()
  readonly type = 'world_state' as const;

  @MessageField()
  entities: SerializedEntity[];

  @MessageField()
  serverTick: number;

  constructor(entities: SerializedEntity[], serverTick: number) {
    this.entities = entities;
    this.serverTick = serverTick;
  }

  static Builder = class implements MessageBuilder<WorldState> {
    entities: SerializedEntity[] = [];
    serverTick = 0;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withEntities(data.entities as SerializedEntity[])
        .withServerTick(data.serverTick as number);
    }

    withEntities(entities: SerializedEntity[]): this {
      this.entities = entities;
      return this;
    }

    withServerTick(tick: number): this {
      this.serverTick = tick;
      return this;
    }

    build(): WorldState {
      return new WorldState(this.entities, this.serverTick);
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

