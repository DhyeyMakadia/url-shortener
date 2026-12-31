import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { Logger } from '@nestjs/common';
import { MultiInstanceLock } from './multi-instance.lock.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();
const TTL = 900;

describe('MultiInstanceLock', () => {
  const client = { set: mockFn(), eval: mockFn() };
  let lock: MultiInstanceLock;
  let warn: ReturnType<typeof spyWarn>;

  const spyWarn = () =>
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});

  const startTask = () => {
    let release!: () => void;
    let signal!: AbortSignal;
    const result = lock.runExclusive('key', TTL, (taskSignal) => {
      signal = taskSignal;
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    return { result, release: () => release(), signal: () => signal };
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    warn = spyWarn();
    client.set.mockResolvedValue('OK');
    client.eval.mockResolvedValue(1);
    lock = new MultiInstanceLock({ client } as never);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('should acquire, run the task and release', async () => {
    const task = mockFn().mockResolvedValue(undefined);

    await expect(lock.runExclusive('key', TTL, task)).resolves.toBe(true);

    const token = client.set.mock.calls[0]?.[1] as string;
    expect(client.set).toHaveBeenCalledWith('key', expect.any(String), {
      NX: true,
      PX: TTL,
    });
    expect(task).toHaveBeenCalledTimes(1);
    expect(client.eval).toHaveBeenCalledWith(expect.stringContaining('DEL'), {
      keys: ['key'],
      arguments: [token],
    });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should skip the task when the lock is taken', async () => {
    client.set.mockResolvedValue(null);
    const task = mockFn();

    await expect(lock.runExclusive('key', TTL, task)).resolves.toBe(false);
    expect(task).not.toHaveBeenCalled();
    expect(client.eval).not.toHaveBeenCalled();
  });

  it('should propagate acquire errors', async () => {
    client.set.mockRejectedValue(new Error('down'));

    await expect(lock.runExclusive('key', TTL, mockFn())).rejects.toThrow(
      'down',
    );
  });

  it('should release the lock when the task fails', async () => {
    const task = mockFn().mockRejectedValue(new Error('failed'));

    await expect(lock.runExclusive('key', TTL, task)).rejects.toThrow('failed');
    expect(client.eval).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should keep the lock while renewals succeed', async () => {
    const task = startTask();

    await jest.advanceTimersByTimeAsync(TTL * 3);
    expect(task.signal().aborted).toBe(false);
    expect(client.eval).toHaveBeenCalledWith(
      expect.stringContaining('PEXPIRE'),
      { keys: ['key'], arguments: [expect.any(String), String(TTL)] },
    );

    task.release();
    await expect(task.result).resolves.toBe(true);
  });

  it('should abort when renewal is rejected by Redis ownership', async () => {
    client.eval.mockResolvedValue(0);
    const task = startTask();

    await jest.advanceTimersByTimeAsync(TTL / 3);
    expect(task.signal().aborted).toBe(true);

    task.release();
    await expect(task.result).rejects.toThrow('Lost lock: key');
  });

  it('should warn on renewal errors and abort after expiry', async () => {
    client.eval.mockRejectedValue(new Error('down'));
    const task = startTask();

    await jest.advanceTimersByTimeAsync(TTL / 3);
    expect(warn).toHaveBeenCalledWith('Cannot renew lock key: down');
    expect(task.signal().aborted).toBe(false);

    await jest.advanceTimersByTimeAsync(TTL);
    expect(task.signal().aborted).toBe(true);

    task.release();
    await expect(task.result).rejects.toThrow('Lost lock: key');
  });

  it('should warn when release fails', async () => {
    client.eval.mockRejectedValue(new Error('down'));

    await expect(
      lock.runExclusive('key', TTL, mockFn().mockResolvedValue(undefined)),
    ).resolves.toBe(true);
    expect(warn).toHaveBeenCalledWith(
      'Cannot release lock key; it will expire: down',
    );
  });
});
