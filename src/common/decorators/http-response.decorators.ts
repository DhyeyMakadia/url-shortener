import { SetMetadata } from '@nestjs/common';

export const SKIP_RESPONSE_WRAP = 'skipResponseWrap';
export const RESPONSE_MESSAGE = 'responseMessage';

export const SkipResponseWrap = () => SetMetadata(SKIP_RESPONSE_WRAP, true);

export const ResponseMessage = (message: string) =>
  SetMetadata(RESPONSE_MESSAGE, message);
