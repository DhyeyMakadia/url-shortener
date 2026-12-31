import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { Logger } from '@nestjs/common';
import { MultiInstancePubSub } from './multi-instance.pub-sub.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();
const flush = () => new Promise((resolve) => setImmediate(resolve));

type Handler = (payload: string, channel: string) => void;

describe('MultiInstancePubSub', () => {
  const client = { publish: mockFn() };
  const subscriber = { on: mockFn(), subscribe: mockFn(), isReady: true };
  let pubSub: MultiInstancePubSub;
  let warn: ReturnType<typeof spyWarn>;

  const spyWarn = () =>
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});

  const subscribeListener = () => {
    const listener = jest.fn<(message: string) => void>();
    pubSub.subscribe('channel', listener);
    const handler = subscriber.subscribe.mock.calls[0]?.[1] as Handler;
    return { listener, handler };
  };

  beforeEach(() => {
    jest.resetAllMocks();
    subscriber.isReady = true;
    warn = spyWarn();
    pubSub = new MultiInstancePubSub({ client, subscriber } as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('publish', () => {
    it('should publish the message in an envelope', async () => {
      await pubSub.publish('channel', 'hello');

      const payload = client.publish.mock.calls[0]?.[1] as string;
      expect(client.publish).toHaveBeenCalledWith('channel', payload);
      expect(JSON.parse(payload)).toEqual({
        sender: expect.any(String),
        message: 'hello',
      });
    });

    it('should warn instead of throwing on failure', async () => {
      client.publish.mockRejectedValue(new Error('down'));

      await expect(pubSub.publish('channel', 'hello')).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith('Cannot publish to channel: down');
    });
  });

  describe('subscribe', () => {
    it('should subscribe when the subscriber is ready', () => {
      subscribeListener();

      expect(subscriber.subscribe).toHaveBeenCalledWith(
        'channel',
        expect.any(Function),
      );
    });

    it('should subscribe once the subscriber becomes ready', async () => {
      subscriber.isReady = false;
      pubSub.subscribe('channel', () => {});
      expect(subscriber.subscribe).not.toHaveBeenCalled();

      subscriber.isReady = true;
      const onReady = subscriber.on.mock.calls[0]?.[1] as () => void;
      onReady();
      await flush();

      expect(subscriber.on).toHaveBeenCalledWith('ready', expect.any(Function));
      expect(subscriber.subscribe).toHaveBeenCalledWith(
        'channel',
        expect.any(Function),
      );
    });

    it('should reject a second listener on a channel', () => {
      pubSub.subscribe('channel', () => {});

      expect(() => pubSub.subscribe('channel', () => {})).toThrow(
        'Channel "channel" already has a listener.',
      );
    });

    it('should warn when subscribing fails', async () => {
      subscriber.subscribe.mockRejectedValue(new Error('down'));

      pubSub.subscribe('channel', () => {});
      await flush();

      expect(warn).toHaveBeenCalledWith('Cannot subscribe to channel: down');
    });
  });

  describe('incoming messages', () => {
    it('should deliver messages from other instances', () => {
      const { listener, handler } = subscribeListener();

      handler(JSON.stringify({ sender: 'other', message: 'hello' }), 'channel');

      expect(listener).toHaveBeenCalledWith('hello');
    });

    it('should ignore its own messages', async () => {
      const { listener, handler } = subscribeListener();
      await pubSub.publish('channel', 'hello');

      handler(client.publish.mock.calls[0]?.[1] as string, 'channel');

      expect(listener).not.toHaveBeenCalled();
    });

    it('should warn on an invalid payload', () => {
      const { listener, handler } = subscribeListener();

      handler('not-json', 'channel');

      expect(listener).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Cannot handle message on channel:'),
      );
    });
  });
});
