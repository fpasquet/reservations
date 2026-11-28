import { Inject, Injectable } from '@nestjs/common';
import { DomainError } from '../shared/domain-error.js';
import type { ClosedDay } from './closed-day.js';
import { PublicHolidays } from './public-holidays.js';

/** Les jours de fermeture ; pour l'instant, les jours fériés. */
@Injectable()
export class ClosedDaysService {
  constructor(@Inject(PublicHolidays) private readonly holidays: PublicHolidays) {}

  /** La fermeture de cette date (YYYY-MM-DD, à Paris), ou null si l'espace est ouvert. */
  async on(date: string): Promise<ClosedDay | null> {
    const name = await this.holidays.nameOf(date);
    return name === null ? null : { date, reason: name };
  }

  /** Refuse une réservation un jour de fermeture. */
  async checkOpen(date: string): Promise<void> {
    const closed = await this.on(date);
    if (closed) {
      throw new DomainError('CLOSED_DAY', `the space is closed on ${date} (${closed.reason})`, 'startsAt');
    }
  }
}
