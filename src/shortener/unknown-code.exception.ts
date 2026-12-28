import { NotFoundException } from '@nestjs/common';

export const URL_UNAVAILABLE_MESSAGE =
  'This short URL is invalid or no longer available.';

export class UnknownCodeException extends NotFoundException {
  constructor() {
    super(URL_UNAVAILABLE_MESSAGE);
  }
}
