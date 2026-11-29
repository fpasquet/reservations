import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, type Clock } from '../shared/clock.js';
import { isIsoDate, parisDateTime } from '../shared/paris-time.js';
import type { ClosedDay } from './closed-day.js';

export const PUBLIC_HOLIDAYS_URL = 'https://calendrier.api.gouv.fr/jours-feries/metropole.json';

/** Lit la liste brute des jours fériés ({ "2026-01-01": "1er janvier", … }) ; remplaçable dans les tests. */
export type HolidaysFetcher = () => Promise<unknown>;
export const HOLIDAYS_FETCHER = Symbol('HOLIDAYS_FETCHER');

const TIMEOUT_MS = 5_000;
// Après un échec, on ne relance pas l'API à chaque requête : on réessaie au plus une fois par heure.
const RETRY_AFTER_MS = 60 * 60_000;

/** Interroge l'API calendrier.api.gouv.fr (délai de 5 s) et renvoie sa réponse JSON brute ; lève une erreur si elle échoue. */
export const fetchPublicHolidays: HolidaysFetcher = async () => {
  const response = await fetch(PUBLIC_HOLIDAYS_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${PUBLIC_HOLIDAYS_URL} answered ${response.status}`);
  return response.json();
};

/** Les jours fériés de la réponse de l'API, ou une erreur si elle n'a pas la forme attendue. */
export function parsePublicHolidays(payload: unknown): ClosedDay[] {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('public holidays must be an object of dates');
  }
  const entries = Object.entries(payload);
  if (entries.length === 0) throw new Error('public holidays list is empty');
  return entries.map(([date, name]) => {
    if (!isIsoDate(date) || typeof name !== 'string' || name.trim() === '') {
      throw new Error(`invalid public holiday ${date}`);
    }
    return { date, reason: name.trim() };
  });
}

/**
 * Les jours fériés de France métropolitaine, relus une fois par jour (de Paris) depuis calendrier.api.gouv.fr.
 * Si l'API ne répond pas, la dernière liste connue reste valable.
 */
@Injectable()
export class PublicHolidays {
  private readonly logger = new Logger(PublicHolidays.name);
  private holidays = new Map<string, string>();
  private loadedOn: string | null = null;
  private failedAt: number | null = null;
  private loading: Promise<void> | null = null;

  constructor(
    @Inject(HOLIDAYS_FETCHER) private readonly fetchHolidays: HolidaysFetcher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Le jour férié de cette date, ou null. */
  async on(date: string): Promise<ClosedDay | null> {
    await this.refresh();
    const reason = this.holidays.get(date);
    return reason === undefined ? null : { date, reason };
  }

  /** Les jours fériés entre ces deux dates incluses, dans l'ordre. */
  async between(from: string, to: string): Promise<ClosedDay[]> {
    await this.refresh();
    return [...this.holidays]
      .filter(([date]) => date >= from && date <= to)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, reason]) => ({ date, reason }));
  }

  private refresh(): Promise<void> {
    const now = this.clock.now();
    const today = parisDateTime(now).date;
    if (this.loadedOn === today) return Promise.resolve();
    if (this.failedAt !== null && now.getTime() - this.failedAt < RETRY_AFTER_MS) return Promise.resolve();
    // Les requêtes simultanées attendent la même lecture.
    this.loading ??= this.load(today, now).finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async load(today: string, now: Date): Promise<void> {
    try {
      const holidays = parsePublicHolidays(await this.fetchHolidays());
      this.holidays = new Map(holidays.map(({ date, reason }) => [date, reason]));
      this.loadedOn = today;
      this.failedAt = null;
    } catch (error) {
      this.failedAt = now.getTime();
      this.logger.warn(`public holidays unavailable, keeping the last known list: ${String(error)}`);
    }
  }
}
