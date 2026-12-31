import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SingleInstanceLock } from './single-instance.lock.js';

type LockTask = (signal: AbortSignal) => Promise<void>;

const mockTask = () => jest.fn<LockTask>().mockResolvedValue(undefined);

describe('SingleInstanceLock', () => {
  let lock: SingleInstanceLock;

  beforeEach(() => {
    lock = new SingleInstanceLock();
  });

  it('should run the task with a signal that is not aborted', async () => {
    const task = mockTask();

    await expect(lock.runExclusive('key', 1000, task)).resolves.toBe(true);
    expect(task).toHaveBeenCalledTimes(1);
    expect(task.mock.calls[0]?.[0].aborted).toBe(false);
  });

  it('should skip the task while the same key is running', async () => {
    let release!: () => void;
    const first = lock.runExclusive(
      'key',
      1000,
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const task = mockTask();

    await expect(lock.runExclusive('key', 1000, task)).resolves.toBe(false);
    expect(task).not.toHaveBeenCalled();

    release();
    await expect(first).resolves.toBe(true);
  });

  it('should run different keys concurrently', async () => {
    let release!: () => void;
    const first = lock.runExclusive(
      'a',
      1000,
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );

    await expect(lock.runExclusive('b', 1000, mockTask())).resolves.toBe(true);

    release();
    await first;
  });

  it('should release the key after completion', async () => {
    await lock.runExclusive('key', 1000, mockTask());

    await expect(lock.runExclusive('key', 1000, mockTask())).resolves.toBe(
      true,
    );
  });

  it('should release the key when the task fails', async () => {
    const task = mockTask().mockRejectedValue(new Error('failed'));

    await expect(lock.runExclusive('key', 1000, task)).rejects.toThrow(
      'failed',
    );
    await expect(lock.runExclusive('key', 1000, mockTask())).resolves.toBe(
      true,
    );
  });
});
