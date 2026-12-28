import { SharedPubSub } from './shared.pub-sub.js';

export class SingleInstancePubSub extends SharedPubSub {
  publish(): Promise<void> {
    return Promise.resolve();
  }

  subscribe(): void {
    // No other instances, so there is nothing to listen for.
  }
}
