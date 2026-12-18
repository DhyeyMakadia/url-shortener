import { BadRequestException } from '@nestjs/common';

export interface DateRange {
  from?: Date;
  to?: Date;
}

export function buildDateRange(
  from?: string,
  to?: string,
  field = 'Date',
): DateRange {
  if (from && to && from > to) {
    throw new BadRequestException(
      `${field} start date must not be after end date.`,
    );
  }
  return {
    from: from ? new Date(`${from}T00:00:00.000Z`) : undefined,
    to: to ? new Date(`${to}T23:59:59.999Z`) : undefined,
  };
}
