import { describe, expect, it } from 'vitest';
import { parsePublicHolidays, PublicHolidays } from './public-holidays.js';

const holidays = { '2026-11-11': 'Armistice', '2026-12-25': 'Jour de Noël' };

function setup(start: string) {
  const clock = { current: new Date(start) };
  const source = { current: holidays as unknown, fetches: 0 };
  const service = new PublicHolidays(
    () => {
      source.fetches += 1;
      return source.current instanceof Error ? Promise.reject(source.current) : Promise.resolve(source.current);
    },
    { now: () => clock.current },
  );
  return { clock, source, service };
}

describe('parsePublicHolidays', () => {
  it('reads the dates and names of the public API', () => {
    expect(parsePublicHolidays(holidays)).toEqual([
      { date: '2026-11-11', reason: 'Armistice' },
      { date: '2026-12-25', reason: 'Jour de Noël' },
    ]);
  });

  it.each([null, [], {}, { '2026-13-01': 'Faux' }, { '2026-11-11': 42 }, { '2026-11-11': ' ' }])(
    'refuses an unexpected payload %j',
    (payload) => {
      expect(() => parsePublicHolidays(payload)).toThrow();
    },
  );
});

describe('PublicHolidays', () => {
  it('gives the public holiday of a date, or null', async () => {
    const { service } = setup('2026-11-02T09:00:00+01:00');
    expect(await service.on('2026-11-11')).toEqual({ date: '2026-11-11', reason: 'Armistice' });
    expect(await service.on('2026-11-12')).toBeNull();
  });

  it('reads the list once a day, Paris time', async () => {
    const { clock, source, service } = setup('2026-11-02T09:00:00+01:00');
    await Promise.all([service.on('2026-11-11'), service.on('2026-11-12')]);
    clock.current = new Date('2026-11-02T23:59:00+01:00');
    await service.on('2026-11-11');
    expect(source.fetches).toBe(1);

    clock.current = new Date('2026-11-03T00:00:00+01:00');
    await service.on('2026-11-11');
    expect(source.fetches).toBe(2);
  });

  it('keeps the last known list when the API does not answer', async () => {
    const { clock, source, service } = setup('2026-11-02T09:00:00+01:00');
    await service.on('2026-11-11');
    source.current = new Error('timeout');
    clock.current = new Date('2026-11-03T09:00:00+01:00');
    expect(await service.on('2026-11-11')).toEqual({ date: '2026-11-11', reason: 'Armistice' });
    expect(source.fetches).toBe(2);
  });

  it('keeps the last known list when the API answers something unexpected', async () => {
    const { clock, source, service } = setup('2026-11-02T09:00:00+01:00');
    await service.on('2026-11-11');
    source.current = {};
    clock.current = new Date('2026-11-03T09:00:00+01:00');
    expect(await service.on('2026-11-11')).toEqual({ date: '2026-11-11', reason: 'Armistice' });
  });

  it('retries a failed read an hour later rather than at every request', async () => {
    const { clock, source, service } = setup('2026-11-02T09:00:00+01:00');
    source.current = new Error('timeout');
    expect(await service.on('2026-11-11')).toBeNull();
    clock.current = new Date('2026-11-02T09:30:00+01:00');
    await service.on('2026-11-11');
    expect(source.fetches).toBe(1);

    source.current = holidays;
    clock.current = new Date('2026-11-02T10:00:00+01:00');
    expect(await service.on('2026-11-11')).toEqual({ date: '2026-11-11', reason: 'Armistice' });
    expect(source.fetches).toBe(2);
  });

  it('lists the public holidays of a period, in order', async () => {
    const { service } = setup('2026-11-02T09:00:00+01:00');
    expect(await service.between('2026-11-01', '2026-11-30')).toEqual([{ date: '2026-11-11', reason: 'Armistice' }]);
  });
});
