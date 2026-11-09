/**
 * Network lifecycle events - all extend BaseEvent and use @GameEvent
 * 
 * These events are dispatched by NetworkHost and NetworkClient to notify
 * systems about connection lifecycle changes. They are marked with
 * immediate: true to be dispatched inline rather than queued.
 */

import { BaseEvent, GameEvent, EventBuilder } from '../../utils/EventTypes';
import { Field } from '../../serialization/fields';
import { SerializedEntity } from '../messages/types';
import { NetworkOperation } from '../messages/operations';

// ============================================
// NetworkHost Events
// ============================================

@GameEvent({ immediate: true, networkable: false })
export class ClientConnectEvent extends BaseEvent {
  @Field() readonly clientId: string;

  constructor(clientId: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.clientId = clientId;
  }

  static Builder = class implements EventBuilder<ClientConnectEvent> {
    _clientId = '';
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withClientId(data.clientId as string)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withClientId(id: string) { this._clientId = id; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new ClientConnectEvent(this._clientId, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class ClientDisconnectEvent extends BaseEvent {
  @Field() readonly clientId: string;
  @Field() readonly reason?: string;

  constructor(clientId: string, reason?: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.clientId = clientId;
    this.reason = reason;
  }

  static Builder = class implements EventBuilder<ClientDisconnectEvent> {
    _clientId = '';
    _reason?: string;
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withClientId(data.clientId as string)
        .withReason(data.reason as string | undefined)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withClientId(id: string) { this._clientId = id; return this; }
    withReason(reason?: string) { this._reason = reason; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new ClientDisconnectEvent(this._clientId, this._reason, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class ClientJoinRequestEvent extends BaseEvent {
  @Field() readonly clientId: string;
  @Field() readonly playerName: string;

  constructor(clientId: string, playerName: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.clientId = clientId;
    this.playerName = playerName;
  }

  static Builder = class implements EventBuilder<ClientJoinRequestEvent> {
    _clientId = '';
    _playerName = '';
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withClientId(data.clientId as string)
        .withPlayerName(data.playerName as string)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withClientId(id: string) { this._clientId = id; return this; }
    withPlayerName(name: string) { this._playerName = name; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new ClientJoinRequestEvent(this._clientId, this._playerName, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: true })
export class ClientJoinEvent extends BaseEvent {
  @Field() readonly clientId: string;
  @Field() readonly playerName: string;

  constructor(clientId: string, playerName: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.clientId = clientId;
    this.playerName = playerName;
  }

  static Builder = class implements EventBuilder<ClientJoinEvent> {
    _clientId = '';
    _playerName = '';
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withClientId(data.clientId as string)
        .withPlayerName(data.playerName as string)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withClientId(id: string) { this._clientId = id; return this; }
    withPlayerName(name: string) { this._playerName = name; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new ClientJoinEvent(this._clientId, this._playerName, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class GameActionEvent extends BaseEvent {
  @Field() readonly clientId: string;
  @Field() readonly action: string;
  @Field() readonly args: unknown[];

  constructor(clientId: string, action: string, args: unknown[], sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.clientId = clientId;
    this.action = action;
    this.args = args;
  }

  static Builder = class implements EventBuilder<GameActionEvent> {
    _clientId = '';
    _action = '';
    _args: unknown[] = [];
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withClientId(data.clientId as string)
        .withAction(data.action as string)
        .withArgs(data.args as unknown[])
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withClientId(id: string) { this._clientId = id; return this; }
    withAction(action: string) { this._action = action; return this; }
    withArgs(args: unknown[]) { this._args = args; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new GameActionEvent(this._clientId, this._action, this._args, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class HostErrorEvent extends BaseEvent {
  @Field() readonly error: Error;
  @Field() readonly clientId?: string;

  constructor(error: Error, clientId?: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.error = error;
    this.clientId = clientId;
  }

  static Builder = class implements EventBuilder<HostErrorEvent> {
    _error: Error = new Error('Unknown error');
    _clientId?: string;
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withError(data.error as Error)
        .withClientId(data.clientId as string | undefined)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withError(error: Error) { this._error = error; return this; }
    withClientId(id?: string) { this._clientId = id; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new HostErrorEvent(this._error, this._clientId, this._sourceEntityId); }
  };
}

// ============================================
// NetworkClient Events
// ============================================

@GameEvent({ immediate: true, networkable: false })
export class ConnectEvent extends BaseEvent {
  constructor(sourceEntityId?: string) {
    super(sourceEntityId, false);
  }

  static Builder = class implements EventBuilder<ConnectEvent> {
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new ConnectEvent(this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class DisconnectEvent extends BaseEvent {
  @Field() readonly reason?: string;

  constructor(reason?: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.reason = reason;
  }

  static Builder = class implements EventBuilder<DisconnectEvent> {
    _reason?: string;
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withReason(data.reason as string | undefined)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withReason(reason?: string) { this._reason = reason; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new DisconnectEvent(this._reason, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class JoinAcceptedEvent extends BaseEvent {
  @Field() readonly clientId: string;

  constructor(clientId: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.clientId = clientId;
  }

  static Builder = class implements EventBuilder<JoinAcceptedEvent> {
    _clientId = '';
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withClientId(data.clientId as string)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withClientId(id: string) { this._clientId = id; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new JoinAcceptedEvent(this._clientId, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class JoinRejectedEvent extends BaseEvent {
  @Field() readonly reason: string;

  constructor(reason: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.reason = reason;
  }

  static Builder = class implements EventBuilder<JoinRejectedEvent> {
    _reason = '';
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withReason(data.reason as string)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withReason(reason: string) { this._reason = reason; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new JoinRejectedEvent(this._reason, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class WorldStateEvent extends BaseEvent {
  @Field() readonly entities: SerializedEntity[];
  @Field() readonly serverTick: number;

  constructor(entities: SerializedEntity[], serverTick: number, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.entities = entities;
    this.serverTick = serverTick;
  }

  static Builder = class implements EventBuilder<WorldStateEvent> {
    _entities: SerializedEntity[] = [];
    _serverTick = 0;
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withEntities(data.entities as SerializedEntity[])
        .withServerTick(data.serverTick as number)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withEntities(entities: SerializedEntity[]) { this._entities = entities; return this; }
    withServerTick(tick: number) { this._serverTick = tick; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new WorldStateEvent(this._entities, this._serverTick, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class OperationBatchEvent extends BaseEvent {
  @Field() readonly operations: NetworkOperation[];
  @Field() readonly serverTick: number;

  constructor(operations: NetworkOperation[], serverTick: number, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.operations = operations;
    this.serverTick = serverTick;
  }

  static Builder = class implements EventBuilder<OperationBatchEvent> {
    _operations: NetworkOperation[] = [];
    _serverTick = 0;
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withOperations(data.operations as NetworkOperation[])
        .withServerTick(data.serverTick as number)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withOperations(ops: NetworkOperation[]) { this._operations = ops; return this; }
    withServerTick(tick: number) { this._serverTick = tick; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new OperationBatchEvent(this._operations, this._serverTick, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class MutatorResponseEvent extends BaseEvent {
  @Field() readonly success: boolean;
  @Field() readonly clientTick: number;
  @Field() readonly serverTick: number;
  @Field() readonly reason?: string;

  constructor(success: boolean, clientTick: number, serverTick: number, reason?: string, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.success = success;
    this.clientTick = clientTick;
    this.serverTick = serverTick;
    this.reason = reason;
  }

  static Builder = class implements EventBuilder<MutatorResponseEvent> {
    _success = false;
    _clientTick = 0;
    _serverTick = 0;
    _reason?: string;
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withSuccess(data.success as boolean)
        .withClientTick(data.clientTick as number)
        .withServerTick(data.serverTick as number)
        .withReason(data.reason as string | undefined)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withSuccess(success: boolean) { this._success = success; return this; }
    withClientTick(tick: number) { this._clientTick = tick; return this; }
    withServerTick(tick: number) { this._serverTick = tick; return this; }
    withReason(reason?: string) { this._reason = reason; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new MutatorResponseEvent(this._success, this._clientTick, this._serverTick, this._reason, this._sourceEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class GameEventReceived extends BaseEvent {
  @Field() readonly eventType: string;
  @Field() readonly data: Record<string, unknown>;
  @Field() readonly serverTick: number;
  @Field() readonly targetEntityId?: string;

  constructor(
    eventType: string,
    data: Record<string, unknown>,
    serverTick: number,
    sourceEntityId?: string,
    targetEntityId?: string
  ) {
    super(sourceEntityId, false);
    this.eventType = eventType;
    this.data = data;
    this.serverTick = serverTick;
    this.targetEntityId = targetEntityId;
  }

  static Builder = class implements EventBuilder<GameEventReceived> {
    _eventType = '';
    _data: Record<string, unknown> = {};
    _serverTick = 0;
    _sourceEntityId?: string;
    _targetEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withEventType(data.eventType as string)
        .withData(data.data as Record<string, unknown>)
        .withServerTick(data.serverTick as number)
        .withSourceEntityId(data.sourceEntityId as string | undefined)
        .withTargetEntityId(data.targetEntityId as string | undefined);
    }

    withEventType(type: string) { this._eventType = type; return this; }
    withData(data: Record<string, unknown>) { this._data = data; return this; }
    withServerTick(tick: number) { this._serverTick = tick; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    withTargetEntityId(id?: string) { this._targetEntityId = id; return this; }
    build() { return new GameEventReceived(this._eventType, this._data, this._serverTick, this._sourceEntityId, this._targetEntityId); }
  };
}

@GameEvent({ immediate: true, networkable: false })
export class ClientErrorEvent extends BaseEvent {
  @Field() readonly error: Error;

  constructor(error: Error, sourceEntityId?: string) {
    super(sourceEntityId, false);
    this.error = error;
  }

  static Builder = class implements EventBuilder<ClientErrorEvent> {
    _error: Error = new Error('Unknown error');
    _sourceEntityId?: string;

    static create() { return new this(); }
    static fromData(data: Record<string, unknown>) {
      return this.create()
        .withError(data.error as Error)
        .withSourceEntityId(data.sourceEntityId as string | undefined);
    }

    withError(error: Error) { this._error = error; return this; }
    withSourceEntityId(id?: string) { this._sourceEntityId = id; return this; }
    build() { return new ClientErrorEvent(this._error, this._sourceEntityId); }
  };
}
