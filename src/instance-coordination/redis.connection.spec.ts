import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { Logger } from '@nestjs/common';
import { RedisConnection } from './redis.connection.js';

const createFakeClient = () => ({
  connect: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  quit: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  destroy: jest.fn<() => void>(),
  isOpen: true,
  isReady: true,
});

describe('RedisConnection', () => {
  let connection: RedisConnection;
  let client: ReturnType<typeof createFakeClient>;
  let subscriber: ReturnType<typeof createFakeClient>;
  let log: ReturnType<typeof spyLogger>;
  let warn: ReturnType<typeof spyLogger>;
  let error: ReturnType<typeof spyLogger>;

  const spyLogger = (method: 'log' | 'warn' | 'error') =>
    jest.spyOn(Logger.prototype, method).mockImplementation(() => {});

  const useFakeClients = () => {
    client = createFakeClient();
    subscriber = createFakeClient();
    Object.assign(connection as object, { client, subscriber });
  };

  beforeEach(() => {
    log = spyLogger('log');
    warn = spyLogger('warn');
    error = spyLogger('error');
    connection = new RedisConnection('redis://localhost:6379');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('events', () => {
    it('should log an outage once and then the recovery', () => {
      connection.client.emit('ready');
      connection.client.emit('error', new Error('down'));
      connection.client.emit('error', new Error('down'));
      connection.client.emit('ready');

      expect(log).toHaveBeenNthCalledWith(1, 'client connected.');
      expect(error).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledWith(
        'client unavailable (down); retrying in the background.',
      );
      expect(log).toHaveBeenNthCalledWith(2, 'client reconnected.');
    });

    it('should watch the subscriber separately', () => {
      connection.subscriber.emit('error', new Error('down'));

      expect(error).toHaveBeenCalledWith(
        'subscriber unavailable (down); retrying in the background.',
      );
    });
  });

  describe('onModuleInit', () => {
    beforeEach(useFakeClients);

    it('should connect both clients', async () => {
      await connection.onModuleInit();

      expect(client.connect).toHaveBeenCalled();
      expect(subscriber.connect).toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    });

    it('should start anyway when connecting fails', async () => {
      client.connect.mockRejectedValue(new Error('down'));
      client.isReady = false;

      await expect(connection.onModuleInit()).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Not connected after 5000ms.'),
      );
    });

    it('should stop waiting after the timeout', async () => {
      subscriber.connect.mockReturnValue(new Promise<void>(() => {}));
      subscriber.isReady = false;

      await connection.onModuleInit();

      expect(warn).toHaveBeenCalledTimes(1);
    }, 10_000);
  });

  describe('onModuleDestroy', () => {
    beforeEach(useFakeClients);

    it('should quit ready clients', async () => {
      await connection.onModuleDestroy();

      expect(client.quit).toHaveBeenCalled();
      expect(subscriber.quit).toHaveBeenCalled();
    });

    it('should destroy open clients that are not ready', async () => {
      client.isReady = false;

      await connection.onModuleDestroy();

      expect(client.destroy).toHaveBeenCalled();
      expect(client.quit).not.toHaveBeenCalled();
    });

    it('should skip closed clients', async () => {
      client.isOpen = false;

      await connection.onModuleDestroy();

      expect(client.quit).not.toHaveBeenCalled();
      expect(client.destroy).not.toHaveBeenCalled();
    });

    it('should warn when closing fails', async () => {
      client.quit.mockRejectedValue(new Error('down'));

      await connection.onModuleDestroy();

      expect(warn).toHaveBeenCalledWith('Error closing Redis: down');
    });
  });
});
