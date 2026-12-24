export abstract class InstanceCoordinator {
  abstract runExclusive(
    key: string,
    ttlMs: number,
    task: (signal: AbortSignal) => Promise<void>,
  ): Promise<boolean>;

  abstract publish(channel: string, message: string): Promise<void>;

  abstract subscribe(
    channel: string,
    listener: (message: string) => void,
  ): void;
}
