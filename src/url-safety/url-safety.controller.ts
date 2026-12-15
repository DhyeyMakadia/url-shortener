import { Controller } from '@nestjs/common';
import { UrlSafetyService } from './url-safety.service.js';

@Controller('url-safety')
export class UrlSafetyController {
  constructor(private readonly urlSafetyService: UrlSafetyService) {}
}
