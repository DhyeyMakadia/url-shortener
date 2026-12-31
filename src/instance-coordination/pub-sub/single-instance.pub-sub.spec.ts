import { beforeEach, describe, expect, it } from '@jest/globals';
import { SingleInstancePubSub } from './single-instance.pub-sub.js';

describe('SingleInstancePubSub', () => {
  let pubSub: SingleInstancePubSub;

  beforeEach(() => {
    pubSub = new SingleInstancePubSub();
  });

  it('should resolve on publish', async () => {
    await expect(pubSub.publish()).resolves.toBeUndefined();
  });

  it('should do nothing on subscribe', () => {
    expect(() => pubSub.subscribe()).not.toThrow();
  });
});
