import { describe, expect, it, vi } from 'vitest';
import { parseHolidays, PublicHolidays } from './public-holidays.js';

const HOUR = 3_600_000;

function holidaysWith(source: () => Promise<Record<string, string>>) {
  const clock = { current: new Date('2026-12-20T10:00:00Z') };
  const fetchHolidays = vi.fn(source);
  const holidays = new PublicHolidays(fetchHolidays, { now: () => clock.current });
  const later = (hours: number) => {
    clock.current = new Date(clock.current.getTime() + hours * HOUR);
  };
  return { holidays, fetchHolidays, later };
}

describe('PublicHolidays', () => {
  it('names the public holiday of a date, and null for another day', async () => {
    const { holidays } = holidaysWith(() => Promise.resolve({ '2026-12-25': 'Jour de Noël' }));
    expect(await holidays.nameOf('2026-12-25')).toBe('Jour de Noël');
    expect(await holidays.nameOf('2026-12-24')).toBeNull();
  });

  it('reads the list once a day', async () => {
    const { holidays, fetchHolidays, later } = holidaysWith(() => Promise.resolve({ '2026-12-25': 'Jour de Noël' }));
    await Promise.all([holidays.nameOf('2026-12-25'), holidays.nameOf('2026-12-26')]);
    later(23);
    await holidays.nameOf('2026-12-25');
    expect(fetchHolidays).toHaveBeenCalledTimes(1);
    later(1);
    await holidays.nameOf('2026-12-25');
    expect(fetchHolidays).toHaveBeenCalledTimes(2);
  });

  it('keeps the last known list when the source fails', async () => {
    const { holidays, fetchHolidays, later } = holidaysWith(() => Promise.resolve({ '2026-12-25': 'Jour de Noël' }));
    await holidays.nameOf('2026-12-25');
    fetchHolidays.mockRejectedValue(new Error('timeout'));
    later(24);
    expect(await holidays.nameOf('2026-12-25')).toBe('Jour de Noël');
    expect(fetchHolidays).toHaveBeenCalledTimes(2);
  });

  it('retries a failed read an hour later, not on every request', async () => {
    const { holidays, fetchHolidays, later } = holidaysWith(() => Promise.reject(new Error('timeout')));
    expect(await holidays.nameOf('2026-12-25')).toBeNull();
    await holidays.nameOf('2026-12-25');
    expect(fetchHolidays).toHaveBeenCalledTimes(1);
    fetchHolidays.mockResolvedValue({ '2026-12-25': 'Jour de Noël' });
    later(1);
    expect(await holidays.nameOf('2026-12-25')).toBe('Jour de Noël');
  });
});

describe('parseHolidays', () => {
  it('reads the published format', () => {
    expect(parseHolidays({ '2026-01-01': '1er janvier' })).toEqual({ '2026-01-01': '1er janvier' });
  });

  it('refuses anything else', () => {
    expect(() => parseHolidays(['2026-01-01'])).toThrow();
    expect(() => parseHolidays({ '01/01/2026': '1er janvier' })).toThrow();
    expect(() => parseHolidays({ '2026-01-01': 1 })).toThrow();
  });
});
