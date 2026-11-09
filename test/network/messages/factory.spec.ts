import 'reflect-metadata';
import { expect } from 'chai';
import { Message, MessageField, MessageRegistry } from '@src/network/messages/decorators';
import { MessageFactory } from '@src/network/messages/factory';
import { ChannelType } from '@src/network/messages/types';

describe('MessageFactory', () => {
  beforeEach(() => {
    MessageRegistry.clear();
  });

  describe('wrap()', () => {
    it('should wrap a registered message in an envelope', () => {
      @Message(ChannelType.CONTROL)
      class TestMessage {
        @MessageField()
        value: string;

        constructor(value: string) {
          this.value = value;
        }
      }

      const factory = new MessageFactory();
      const message = new TestMessage('hello');
      const envelope = factory.wrap(message);

      expect(envelope.channel).to.equal(ChannelType.CONTROL);
      expect(envelope.payload).to.equal(message);
      expect(envelope.sequence).to.equal(0);
      expect(envelope.timestamp).to.be.a('number');
    });

    it('should increment sequence for each message', () => {
      @Message(ChannelType.CONTROL)
      class TestMessage {}

      const factory = new MessageFactory();
      
      const env1 = factory.wrap(new TestMessage());
      const env2 = factory.wrap(new TestMessage());
      const env3 = factory.wrap(new TestMessage());

      expect(env1.sequence).to.equal(0);
      expect(env2.sequence).to.equal(1);
      expect(env3.sequence).to.equal(2);
    });

    it('should throw for unregistered message', () => {
      class UnregisteredMessage {}

      const factory = new MessageFactory();
      
      expect(() => factory.wrap(new UnregisteredMessage())).to.throw(
        /UnregisteredMessage.*not registered/
      );
    });

    it('should set timestamp', () => {
      @Message(ChannelType.CONTROL)
      class TestMessage {}

      const factory = new MessageFactory();
      const before = Date.now();
      const envelope = factory.wrap(new TestMessage());
      const after = Date.now();

      expect(envelope.timestamp).to.be.at.least(before);
      expect(envelope.timestamp).to.be.at.most(after);
    });
  });

  describe('createEnvelope()', () => {
    it('should create envelope with specified channel', () => {
      const factory = new MessageFactory();
      const payload = { data: 'test' };
      
      const envelope = factory.createEnvelope(ChannelType.STATE, payload);

      expect(envelope.channel).to.equal(ChannelType.STATE);
      expect(envelope.payload).to.equal(payload);
    });
  });

  describe('sequence management', () => {
    it('should reset sequence', () => {
      @Message(ChannelType.CONTROL)
      class TestMessage {}

      const factory = new MessageFactory();
      
      factory.wrap(new TestMessage());
      factory.wrap(new TestMessage());
      expect(factory.getSequence()).to.equal(2);

      factory.resetSequence();
      expect(factory.getSequence()).to.equal(0);
    });
  });
});

