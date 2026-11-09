import { World, OperationFactory, createClientContext } from '../../core';
import { SerializationRegistry, MutatorArgs } from '../../serialization';
import {
  ChannelType,
  MessageEnvelope,
  MutatorPayload,
  MutatorRequestPayload,
} from '../messages/types';
import { MessageFactory } from '../messages/factory';
import { MutatorResponse } from '../messages/mutator';
import { ServerChannel } from './Channel';

/**
 * Configuration for mutator channel
 */
export type MutatorChannelConfig = {
  /** Whether to validate ownership before applying mutations */
  validateOwnership?: boolean;
  /** Environment for error handling ('development' = throw, 'production' = silent) */
  environment?: 'development' | 'production';
};

/**
 * Server-side mutator channel for handling client mutation requests.
 * Validates and queues mutations for execution in the game world.
 */
export class MutatorChannel implements ServerChannel<MutatorPayload, MutatorPayload> {
  readonly channelType = ChannelType.MUTATOR;

  world: World;
  messages: MessageFactory;
  config: MutatorChannelConfig;
  serverTick = 0;
  sendCallback: ((clientId: string, data: string) => void) | null = null;

  constructor(
    world: World,
    messages: MessageFactory,
    config: MutatorChannelConfig = {}
  ) {
    this.world = world;
    this.messages = messages;
    this.config = {
      validateOwnership: true,
      environment: 'production',
      ...config,
    };
  }

  /**
   * Set the send callback for responses
   */
  setSendCallback(callback: (clientId: string, data: string) => void): void {
    this.sendCallback = callback;
  }

  /**
   * Update server tick (call this each game tick)
   */
  setServerTick(tick: number): void {
    this.serverTick = tick;
  }

  handleMessage(clientId: string, envelope: MessageEnvelope<MutatorPayload>): void {
    const payload = envelope.payload;

    if (payload.type === 'mutator_request') {
      this.handleMutatorRequest(clientId, payload);
    }
    // Server doesn't handle mutator_response (that's sent TO clients)
  }

  canHandle(envelope: MessageEnvelope<unknown>): boolean {
    return envelope.channel === ChannelType.MUTATOR;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  shouldSendTo(_clientId: string, _message: MutatorPayload): boolean {
    return true;
  }

  handleMutatorRequest(clientId: string, request: MutatorRequestPayload): void {
    const { entityId, componentType, mutator, args, clientTick } = request;

    // Look up the mutator from the registry
    const mutatorFn = SerializationRegistry.getMutator(componentType, mutator);
    if (!mutatorFn) {
      this.sendResponse(clientId, false, clientTick, `Unknown mutator: ${componentType}.${mutator}`);
      return;
    }

    // Get the component's dirty flag from the registry
    const dirtyFlag = SerializationRegistry.getDirtyFlag(componentType);

    // Create the operation with client context
    const context = createClientContext(clientId, this.config.environment ?? 'production');
    const operation = OperationFactory.networkMutator(
      entityId,
      componentType,
      mutator,
      mutatorFn,
      args as MutatorArgs,
      dirtyFlag,
      context,
      clientTick
    );

    // Queue the operation for execution on next world update
    this.world.queueOperation(operation);

    // Note: We send success response optimistically here.
    // If the operation fails during execution, the client will notice
    // via state reconciliation (their optimistic update won't match server state).
    // A more robust implementation would track operation results and send
    // failure responses, but that adds complexity.
    this.sendResponse(clientId, true, clientTick);
  }

  sendResponse(
    clientId: string,
    success: boolean,
    clientTick: number,
    reason?: string
  ): void {
    if (!this.sendCallback) return;

    const message = MutatorResponse.Builder.create()
      .withSuccess(success)
      .withClientTick(clientTick)
      .withServerTick(this.serverTick)
      .withReason(reason)
      .send(this.messages);
    this.sendCallback(clientId, JSON.stringify(message));
  }

  /**
   * Builder for MutatorChannel
   */
  static Builder = class {
    world: World | null = null;
    messages: MessageFactory | null = null;
    validateOwnership = true;
    environment: 'development' | 'production' = 'production';

    static create(): InstanceType<typeof MutatorChannel.Builder> {
      return new MutatorChannel.Builder();
    }

    withWorld(world: World): this {
      this.world = world;
      return this;
    }

    withMessageFactory(messages: MessageFactory): this {
      this.messages = messages;
      return this;
    }

    withOwnershipValidation(enabled = true): this {
      this.validateOwnership = enabled;
      return this;
    }

    withEnvironment(env: 'development' | 'production'): this {
      this.environment = env;
      return this;
    }

    build(): MutatorChannel {
      if (!this.world) {
        throw new Error('World is required for MutatorChannel');
      }
      if (!this.messages) {
        throw new Error('MessageFactory is required for MutatorChannel');
      }
      return new MutatorChannel(this.world, this.messages, {
        validateOwnership: this.validateOwnership,
        environment: this.environment,
      });
    }
  };
}

