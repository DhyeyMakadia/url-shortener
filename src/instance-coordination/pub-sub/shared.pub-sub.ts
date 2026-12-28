export abstract class SharedPubSub {
  abstract publish(channel: string, message: string): Promise<void>;

  abstract subscribe(
    channel: string,
    listener: (message: string) => void,
  ): void;
}
