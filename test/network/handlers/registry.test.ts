import { expect } from 'chai';
import {
  MessageHandlerRegistry,
  IMessageHandler,
  HandlerContext,
  HandlerFor,
} from '@src/network/handlers';
import { MessageFactory } from '@src/network/messages/factory';

describe('MessageHandlerRegistry', () => {
  // Test message class
  class TestMessage {
    readonly type = 'test_message' as const;
    constructor(public value: string) {}
  }

  // Test handler
  class TestMessageHandler implements IMessageHandler<TestMessage, string> {
    handle(clientId: string, payload: TestMessage, context: HandlerContext): string {
      return `${clientId}:${payload.value}`;
    }
  }

  // Note: We don't clear the registry between tests because handlers
  // are registered via decorators at module load time.

  describe('register', () => {
    it('should register a handler for a message type', () => {
      MessageHandlerRegistry.register('test_message', TestMessage, TestMessageHandler);
      
      expect(MessageHandlerRegistry.hasHandler('test_message')).to.be.true;
    });

    it('should store message class in metadata', () => {
      MessageHandlerRegistry.register('test_message', TestMessage, TestMessageHandler);
      
      const metadata = MessageHandlerRegistry.getMetadata('test_message');
      expect(metadata).to.exist;
      expect(metadata!.messageClass).to.equal(TestMessage);
    });
  });

  describe('getHandler', () => {
    beforeEach(() => {
      MessageHandlerRegistry.register('test_message', TestMessage, TestMessageHandler);
    });

    it('should return handler instance', () => {
      const handler = MessageHandlerRegistry.getHandler('test_message');
      
      expect(handler).to.be.instanceOf(TestMessageHandler);
    });

    it('should cache handler instances', () => {
      const handler1 = MessageHandlerRegistry.getHandler('test_message');
      const handler2 = MessageHandlerRegistry.getHandler('test_message');
      
      expect(handler1).to.equal(handler2);
    });

    it('should return undefined for unregistered type', () => {
      const handler = MessageHandlerRegistry.getHandler('unknown_type');
      
      expect(handler).to.be.undefined;
    });
  });

  describe('dispatch', () => {
    beforeEach(() => {
      MessageHandlerRegistry.register('test_message', TestMessage, TestMessageHandler);
    });

    it('should dispatch message to handler and return result', async () => {
      const context: HandlerContext = {
        messages: new MessageFactory(),
        send: () => {},
        environment: 'development',
      };

      const result = await MessageHandlerRegistry.dispatch(
        'test_message',
        'client-123',
        new TestMessage('hello'),
        context
      );

      expect(result).to.equal('client-123:hello');
    });

    it('should return undefined for unregistered type', async () => {
      const context: HandlerContext = {
        messages: new MessageFactory(),
        send: () => {},
        environment: 'development',
      };

      const result = await MessageHandlerRegistry.dispatch(
        'unknown_type',
        'client-123',
        {},
        context
      );

      expect(result).to.be.undefined;
    });
  });

  describe('getRegisteredTypes', () => {
    it('should return all registered message types', () => {
      class AnotherMessage {
        readonly type = 'another_message' as const;
      }
      class AnotherHandler implements IMessageHandler<AnotherMessage> {
        handle() {}
      }

      MessageHandlerRegistry.register('test_message', TestMessage, TestMessageHandler);
      MessageHandlerRegistry.register('another_message', AnotherMessage, AnotherHandler);

      const types = MessageHandlerRegistry.getRegisteredTypes();

      expect(types).to.include('test_message');
      expect(types).to.include('another_message');
    });
  });

  // Note: @HandlerFor decorator tests are covered by the control handler tests,
  // which verify that the built-in handlers are registered correctly.
});

