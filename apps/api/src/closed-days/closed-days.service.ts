import { Inject, Injectable } from '@nestjs/common';
import { DomainError } from '../shared/domain-error.js';
import type { ClosedDay } from './closed-day.js';
import { PublicHolidays } from './public-holidays.js';

/** Les jours où l'espace est fermé ; pour l'instant, les jours fériés. */
@Injectable()
export class ClosedDaysService {
  constructor(@Inject(PublicHolidays) private readonly holidays: PublicHolidays) {}

  /** La fermeture de cette journée (YYYY-MM-DD, à Paris), ou null si l'espace est ouvert. */
  closureOf(date: string): Promise<ClosedDay | null> {
    return this.holidays.on(date);
  }

  /** Les fermetures entre ces deux dates incluses. */
  between(from: string, to: string): Promise<ClosedDay[]> {
    return this.holidays.between(from, to);
  }

  /** Refuse une réservation un jour de fermeture. */
  async checkOpen(date: string, field = 'startsAt'): Promise<void> {
    const closure = await this.closureOf(date);
    if (closure) throw new DomainError('CLOSED_DAY', `the space is closed on ${date}: ${closure.reason}`, field);
  }
}
