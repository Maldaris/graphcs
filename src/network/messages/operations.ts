import { Message, MessageField, MessageBuilder } from './decorators';
import { ChannelType, SerializedComponent } from './types';
import { MessageFactory } from './factory';

// ============================================
// Network Operation Types
// ============================================

/**
 * Base fields for all network operations
 */
type NetworkOperationBase = {
  /** Server tick when this operation was generated */
  serverTick: number;
};

/**
 * Set (add or update) a component on an entity.
 * This is the most common operation - the result of any component modification.
 */
export type SetComponentOperation = NetworkOperationBase & {
  op: 'set_component';
  entityId: string;
  component: SerializedComponent;
};

/**
 * Remove a component from an entity
 */
export type RemoveComponentOperation = NetworkOperationBase & {
  op: 'remove_component';
  entityId: string;
  componentType: string;
};

/**
 * Create a new entity with initial components
 */
export type CreateEntityOperation = NetworkOperationBase & {
  op: 'create_entity';
  entityId: string;
  parentId: string | null;
  /** Slot ID if this entity should be placed in a parent's named slot */
  slotId?: string | null;
  components: SerializedComponent[];
  /** Registered slot IDs for this entity (for containers) */
  registeredSlots?: string[];
};

/**
 * Delete an entity
 */
export type DeleteEntityOperation = NetworkOperationBase & {
  op: 'delete_entity';
  entityId: string;
};

/**
 * Move an entity to a new parent (and optionally into a slot)
 */
export type MoveEntityOperation = NetworkOperationBase & {
  op: 'move_entity';
  entityId: string;
  newParentId: string | null;
  /** Slot ID if moving into a named slot */
  slotId?: string | null;
};

/**
 * Union of all network operation types
 */
export type NetworkOperation =
  | SetComponentOperation
  | RemoveComponentOperation
  | CreateEntityOperation
  | DeleteEntityOperation
  | MoveEntityOperation;

/**
 * Type guard for SetComponentOperation
 */
export function isSetComponentOp(op: NetworkOperation): op is SetComponentOperation {
  return op.op === 'set_component';
}

/**
 * Type guard for RemoveComponentOperation
 */
export function isRemoveComponentOp(op: NetworkOperation): op is RemoveComponentOperation {
  return op.op === 'remove_component';
}

/**
 * Type guard for CreateEntityOperation
 */
export function isCreateEntityOp(op: NetworkOperation): op is CreateEntityOperation {
  return op.op === 'create_entity';
}

/**
 * Type guard for DeleteEntityOperation
 */
export function isDeleteEntityOp(op: NetworkOperation): op is DeleteEntityOperation {
  return op.op === 'delete_entity';
}

/**
 * Type guard for MoveEntityOperation
 */
export function isMoveEntityOp(op: NetworkOperation): op is MoveEntityOperation {
  return op.op === 'move_entity';
}

// ============================================
// Operation Batch Message
// ============================================

/**
 * Batch of operations to be applied to the client world.
 * Replaces EntityUpdate and EntityRemoved with a unified operation-based approach.
 */
@Message(ChannelType.STATE)
export class OperationBatch {
  @MessageField()
  readonly type = 'operation_batch' as const;

  @MessageField()
  operations: NetworkOperation[];

  @MessageField()
  serverTick: number;

  constructor(operations: NetworkOperation[], serverTick: number) {
    this.operations = operations;
    this.serverTick = serverTick;
  }

  static Builder = class implements MessageBuilder<OperationBatch> {
    operations: NetworkOperation[] = [];
    serverTick = 0;

    static create() { return new this(); }

    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withOperations(data.operations as NetworkOperation[])
        .withServerTick(data.serverTick as number);
    }

    withOperations(operations: NetworkOperation[]): this {
      this.operations = operations;
      return this;
    }

    addOperation(operation: NetworkOperation): this {
      this.operations.push(operation);
      return this;
    }

    withServerTick(tick: number): this {
      this.serverTick = tick;
      return this;
    }

    build(): OperationBatch {
      return new OperationBatch(this.operations, this.serverTick);
    }

    send(factory: MessageFactory) {
      return factory.wrap(this.build());
    }
  };
}

// ============================================
// Operation Factory Helpers
// ============================================

/**
 * Helper functions to create network operations
 */
export const NetworkOperationFactory = {
  setComponent(
    entityId: string,
    component: SerializedComponent,
    serverTick: number
  ): SetComponentOperation {
    return {
      op: 'set_component',
      entityId,
      component,
      serverTick,
    };
  },

  removeComponent(
    entityId: string,
    componentType: string,
    serverTick: number
  ): RemoveComponentOperation {
    return {
      op: 'remove_component',
      entityId,
      componentType,
      serverTick,
    };
  },

  createEntity(
    entityId: string,
    parentId: string | null,
    components: SerializedComponent[],
    serverTick: number,
    slotId?: string | null,
    registeredSlots?: string[]
  ): CreateEntityOperation {
    return {
      op: 'create_entity',
      entityId,
      parentId,
      slotId,
      components,
      serverTick,
      registeredSlots,
    };
  },

  deleteEntity(
    entityId: string,
    serverTick: number
  ): DeleteEntityOperation {
    return {
      op: 'delete_entity',
      entityId,
      serverTick,
    };
  },

  moveEntity(
    entityId: string,
    newParentId: string | null,
    serverTick: number,
    slotId?: string | null
  ): MoveEntityOperation {
    return {
      op: 'move_entity',
      entityId,
      newParentId,
      slotId,
      serverTick,
    };
  },
};


