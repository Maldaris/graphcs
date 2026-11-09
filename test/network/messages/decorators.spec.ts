import 'reflect-metadata';
import { expect } from 'chai';
import { Message, MessageField, MessageRegistry } from '@src/network/messages/decorators';
import { ChannelType } from '@src/network/messages/types';

describe('Message Decorators', () => {
  beforeEach(() => {
    MessageRegistry.clear();
  });

  describe('@Message decorator', () => {
    it('should register message with channel type', () => {
      @Message(ChannelType.CONTROL)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class TestMessage {
        @MessageField()
        value: string = 'test';
      }

      const metadata = MessageRegistry.getByType('TestMessage');
      expect(metadata).to.not.be.undefined;
      expect(metadata?.channel).to.equal(ChannelType.CONTROL);
      expect(metadata?.type).to.equal('TestMessage');
    });

    it('should register multiple message types', () => {
      @Message(ChannelType.CONTROL)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class ControlMessage {}

      @Message(ChannelType.STATE)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class StateMessage {}

      @Message(ChannelType.MUTATOR)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class MutatorMessage {}

      expect(MessageRegistry.getByType('ControlMessage')?.channel).to.equal(ChannelType.CONTROL);
      expect(MessageRegistry.getByType('StateMessage')?.channel).to.equal(ChannelType.STATE);
      expect(MessageRegistry.getByType('MutatorMessage')?.channel).to.equal(ChannelType.MUTATOR);
    });

    it('should get metadata by class', () => {
      @Message(ChannelType.EVENT)
      class EventMessage {}

      const metadata = MessageRegistry.getByClass(EventMessage);
      expect(metadata).to.not.be.undefined;
      expect(metadata?.channel).to.equal(ChannelType.EVENT);
    });
  });

  describe('@MessageField decorator', () => {
    it('should collect field metadata', () => {
      @Message(ChannelType.CONTROL)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class TestMessage {
        @MessageField()
        name: string = '';

        @MessageField()
        value: number = 0;

        notAField: boolean = false;
      }

      const metadata = MessageRegistry.getByType('TestMessage');
      expect(metadata?.fields).to.have.length(2);
      expect(metadata?.fields.map(f => f.propertyKey)).to.include('name');
      expect(metadata?.fields.map(f => f.propertyKey)).to.include('value');
      expect(metadata?.fields.map(f => f.propertyKey)).to.not.include('notAField');
    });
  });

  describe('MessageRegistry', () => {
    it('should get channel from message instance', () => {
      @Message(ChannelType.CONTROL)
      class TestMessage {}

      const instance = new TestMessage();
      const channel = MessageRegistry.getChannel(instance);
      expect(channel).to.equal(ChannelType.CONTROL);
    });

    it('should get message type from instance', () => {
      @Message(ChannelType.CONTROL)
      class TestMessage {}

      const instance = new TestMessage();
      const type = MessageRegistry.getMessageType(instance);
      expect(type).to.equal('TestMessage');
    });

    it('should return undefined for unregistered instance', () => {
      class UnregisteredMessage {}

      const instance = new UnregisteredMessage();
      expect(MessageRegistry.getChannel(instance)).to.be.undefined;
      expect(MessageRegistry.getMessageType(instance)).to.be.undefined;
    });

    it('should check if type is registered', () => {
      @Message(ChannelType.CONTROL)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class RegisteredMessage {}

      expect(MessageRegistry.isRegistered('RegisteredMessage')).to.be.true;
      expect(MessageRegistry.isRegistered('NotRegistered')).to.be.false;
    });

    it('should list all registered types', () => {
      @Message(ChannelType.CONTROL)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class Message1 {}

      @Message(ChannelType.STATE)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class Message2 {}

      const types = MessageRegistry.getAllTypes();
      expect(types).to.include('Message1');
      expect(types).to.include('Message2');
    });
  });
});

