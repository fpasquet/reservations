import { Controller, Get, Inject, Query } from '@nestjs/common';
import { DomainError } from '../shared/domain-error.js';
import { isIsoDate } from '../shared/paris-time.js';
import type { ClosedDay } from './closed-day.js';
import { ClosedDaysService } from './closed-days.service.js';

// Une période raisonnable pour un calendrier : au plus un an.
const MAX_DAYS = 366;
const DAY = 24 * 60 * 60_000;

function dateFilter(value: string | undefined, field: string): string {
  if (value === undefined || !isIsoDate(value)) {
    throw new DomainError('INVALID_DATE', `${field} must be YYYY-MM-DD`, field);
  }
  return value;
}

@Controller('closed-days')
export class ClosedDaysController {
  constructor(@Inject(ClosedDaysService) private readonly closedDays: ClosedDaysService) {}

  /** `?from=YYYY-MM-DD&to=YYYY-MM-DD` : les jours de fermeture de la période, bornes comprises. */
  @Get()
  list(@Query() query: { from?: string; to?: string }): Promise<ClosedDay[]> {
    const from = dateFilter(query.from, 'from');
    const to = dateFilter(query.to, 'to');
    const days = (Date.parse(to) - Date.parse(from)) / DAY;
    if (days < 0) throw new DomainError('INVALID_DATE', 'to must not be before from', 'to');
    if (days >= MAX_DAYS) throw new DomainError('INVALID_DATE', 'the period lasts at most a year', 'to');
    return this.closedDays.between(from, to);
  }
}
