import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, type Clock } from '../shared/clock.js';

/** Jours fériés de France métropolitaine, publiés par l'État : `{ "2026-12-25": "Jour de Noël", … }`. */
export const PUBLIC_HOLIDAYS_URL = 'https://calendrier.api.gouv.fr/jours-feries/metropole.json';

export const HOLIDAYS_SOURCE = Symbol('HOLIDAYS_SOURCE');

/** Lit la liste des jours fériés : date (YYYY-MM-DD) → nom. */
export type HolidaysSource = () => Promise<Record<string, string>>;

const HOUR = 3_600_000;
const REFRESH_AFTER = 24 * HOUR;
// Si l'API ne répond pas, on réessaie plus tôt, sans l'appeler à chaque demande.
const RETRY_AFTER = HOUR;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const fetchPublicHolidays: HolidaysSource = async () => {
  const response = await fetch(PUBLIC_HOLIDAYS_URL, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`public holidays: HTTP ${response.status}`);
  return parseHolidays(await response.json());
};

export function parseHolidays(payload: unknown): Record<string, string> {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('public holidays: expected an object');
  }
  const entries = Object.entries(payload);
  if (entries.some(([date, name]) => !DATE_PATTERN.test(date) || typeof name !== 'string')) {
    throw new Error('public holidays: expected { "YYYY-MM-DD": name }');
  }
  return Object.fromEntries(entries);
}

/** Les jours fériés, relus une fois par jour ; si la source échoue, la dernière liste connue reste valable. */
@Injectable()
export class PublicHolidays {
  private readonly logger = new Logger(PublicHolidays.name);
  private holidays: Record<string, string> = {};
  private nextRefresh = 0;
  private pending: Promise<void> | null = null;

  constructor(
    @Inject(HOLIDAYS_SOURCE) private readonly source: HolidaysSource,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Le nom du jour férié tombant à cette date (YYYY-MM-DD), ou null. */
  async nameOf(date: string): Promise<string | null> {
    await this.refreshIfStale();
    return Object.hasOwn(this.holidays, date) ? (this.holidays[date] ?? null) : null;
  }

  private refreshIfStale(): Promise<void> {
    if (this.clock.now().getTime() < this.nextRefresh) return Promise.resolve();
    this.pending ??= this.refresh().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async refresh(): Promise<void> {
    try {
      this.holidays = await this.source();
      this.nextRefresh = this.clock.now().getTime() + REFRESH_AFTER;
    } catch (error) {
      this.logger.warn(`public holidays unavailable, keeping the last known list: ${String(error)}`);
      this.nextRefresh = this.clock.now().getTime() + RETRY_AFTER;
    }
  }
}
