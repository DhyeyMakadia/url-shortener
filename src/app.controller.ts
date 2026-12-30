import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiDocs } from './common/decorators/api-docs.decorator.js';
import { ApiTags } from '@nestjs/swagger';

@Controller({ path: 'app/health' })
@ApiTags('Health')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @SkipThrottle()
  @ApiDocs({
    summary: 'Check API and database health',
    ok: 'API is up and the database is connected.',
    unavailable: 'Database is disconnected.',
  })
  checkHealth() {
    return this.appService.checkHealth();
  }
}
