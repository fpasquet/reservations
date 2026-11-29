import { describe, expect, it } from 'vitest';
import { isIsoDate, nextDate, parisDateTime, parisDayRange, parisInstant } from './paris-time.js';

describe('parisInstant', () => {
  it('reads a winter time as UTC+1 and a summer time as UTC+2', () => {
    expect(parisInstant('2026-01-15', 9 * 60).toISOString()).toBe('2026-01-15T08:00:00.000Z');
    expect(parisInstant('2026-07-15', 9 * 60).toISOString()).toBe('2026-07-15T07:00:00.000Z');
  });

  it('is the inverse of parisDateTime', () => {
    const instant = parisInstant('2026-11-03', 14 * 60 + 45);
    expect(parisDateTime(instant)).toEqual({ date: '2026-11-03', minutes: 14 * 60 + 45 });
  });
});

describe('parisDayRange', () => {
  it('covers a whole Paris day', () => {
    const { from, to } = parisDayRange('2026-11-03');
    expect(from.toISOString()).toBe('2026-11-02T23:00:00.000Z');
    expect(to.toISOString()).toBe('2026-11-03T23:00:00.000Z');
  });
});

describe('the days the clocks change', () => {
  it('reads 8:00 and 20:00 in Paris time on 29 March and 25 October 2026', () => {
    expect(parisInstant('2026-03-29', 8 * 60).toISOString()).toBe('2026-03-29T06:00:00.000Z');
    expect(parisInstant('2026-03-29', 20 * 60).toISOString()).toBe('2026-03-29T18:00:00.000Z');
    expect(parisInstant('2026-10-25', 8 * 60).toISOString()).toBe('2026-10-25T07:00:00.000Z');
    expect(parisInstant('2026-10-25', 20 * 60).toISOString()).toBe('2026-10-25T19:00:00.000Z');
  });

  it('covers a 23-hour day in March and a 25-hour day in October', () => {
    const spring = parisDayRange('2026-03-29');
    expect(spring.from.toISOString()).toBe('2026-03-28T23:00:00.000Z');
    expect(spring.to.toISOString()).toBe('2026-03-29T22:00:00.000Z');
    const autumn = parisDayRange('2026-10-25');
    expect(autumn.from.toISOString()).toBe('2026-10-24T22:00:00.000Z');
    expect(autumn.to.toISOString()).toBe('2026-10-25T23:00:00.000Z');
  });
});

describe('isIsoDate', () => {
  it('accepts real calendar dates only', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('03/11/2026')).toBe(false);
  });
});

describe('nextDate', () => {
  it('moves to the next month and year', () => {
    expect(nextDate('2026-12-31')).toBe('2027-01-01');
  });
});
