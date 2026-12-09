import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';

@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);
  readonly client: ReturnType<typeof createClient>;

  constructor(private readonly configService: ConfigService) {
    this.client = createClient({
      url: this.configService.getOrThrow<string>('REDIS_URL'),
    });

    this.client.on('error', (error: { stack: any }) => {
      this.logger.error('Redis client error', error.stack);
    });
  }

  async onModuleInit() {
    await this.client.connect();
    this.logger.log('Connected to Redis successfully.');
  }

  async onModuleDestroy() {
    if (this.client.isOpen) {
      await this.client.quit();
      this.logger.log('Redis connection closed.');
    }
  }
}
