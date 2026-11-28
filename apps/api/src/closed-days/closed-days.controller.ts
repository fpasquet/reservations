import { Controller, Get, Inject, Query } from '@nestjs/common';
import { DomainError } from '../shared/domain-error.js';
import { isIsoDate } from '../shared/paris-time.js';
import type { ClosedDay } from './closed-day.js';
import { ClosedDaysService } from './closed-days.service.js';

@Controller('closed-days')
export class ClosedDaysController {
  constructor(@Inject(ClosedDaysService) private readonly closedDays: ClosedDaysService) {}

  /** `?date=YYYY-MM-DD` : la fermeture de ce jour, dans une liste vide si l'espace est ouvert. */
  @Get()
  async list(@Query('date') date: string | undefined): Promise<ClosedDay[]> {
    if (date === undefined || !isIsoDate(date)) {
      throw new DomainError('INVALID_DATE', 'date must be YYYY-MM-DD', 'date');
    }
    const closed = await this.closedDays.on(date);
    return closed ? [closed] : [];
  }
}
