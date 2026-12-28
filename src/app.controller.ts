import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { AppService } from './app.service.js';
import { SkipThrottle } from '@nestjs/throttler';

@Controller({ path: 'app/health' })
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  checkHealth() {
    return this.appService.checkHealth();
  }
}
