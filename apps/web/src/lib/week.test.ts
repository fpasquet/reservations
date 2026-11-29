import { describe, expect, it } from 'vitest';
import { parisInstant } from './paris-time';
import { dayOfWeek, formatOccupancy, occupancy, planningHref, shiftWeek, weekDays, weekStart } from './week';
import type { Booking } from './types';

let nextId = 1;
function booking(
  roomId: number,
  day: string,
  from: number,
  to: number,
  { endDay = day, cancelledAt = null }: { endDay?: string; cancelledAt?: string | null } = {},
): Booking {
  return {
    id: nextId++,
    room: { id: roomId, name: `Salle ${roomId}` },
    member: { id: 1, fullName: 'Camille Martin' },
    title: 'Réunion',
    attendees: null,
    startsAt: parisInstant(day, from).toISOString(),
    endsAt: parisInstant(endDay, to).toISOString(),
    createdAt: '2026-11-01T09:00:00+01:00',
    cancelledAt,
  };
}

describe('weekDays', () => {
  it('lists Monday to Friday of the week of a weekday', () => {
    expect(weekDays('2026-11-26')).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']);
  });

  it('starts on the day itself for a Monday and stays in the week on Friday', () => {
    expect(weekStart('2026-11-23')).toBe('2026-11-23');
    expect(weekStart('2026-11-27')).toBe('2026-11-23');
  });

  it('opens the following week on Saturday and Sunday', () => {
    expect(weekStart('2026-11-28')).toBe('2026-11-30');
    expect(weekStart('2026-11-29')).toBe('2026-11-30');
  });

  it('crosses months and years', () => {
    expect(weekDays('2026-12-31')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
  });
});

describe('shiftWeek', () => {
  it('moves to the Monday of the previous or next week', () => {
    expect(shiftWeek('2026-11-26', -1)).toBe('2026-11-16');
    expect(shiftWeek('2026-11-26', 1)).toBe('2026-11-30');
    expect(shiftWeek('2026-12-30', 1)).toBe('2027-01-04');
  });
});

describe('occupancy', () => {
  const day = '2026-11-24';

  it('is the booked share of the opening hours of the room', () => {
    const bookings = [booking(1, day, 9 * 60, 12 * 60), booking(2, day, 8 * 60, 20 * 60)];
    expect(occupancy(bookings, 1, day)).toBe(0.25);
    expect(occupancy(bookings, 2, day)).toBe(1);
    expect(occupancy(bookings, 3, day)).toBe(0);
  });

  it('ignores cancelled bookings', () => {
    const bookings = [booking(1, day, 9 * 60, 12 * 60, { cancelledAt: '2026-11-20T10:00:00+01:00' })];
    expect(occupancy(bookings, 1, day)).toBe(0);
  });

  it('counts overlapping bookings once', () => {
    const bookings = [booking(1, day, 9 * 60, 12 * 60), booking(1, day, 11 * 60, 14 * 60)];
    expect(occupancy(bookings, 1, day)).toBe(5 / 12);
  });

  it('only counts the part within the opening hours of that day', () => {
    const overnight = booking(1, day, 18 * 60, 10 * 60, { endDay: '2026-11-25' });
    expect(occupancy([overnight], 1, day)).toBe(2 / 12);
    expect(occupancy([overnight], 1, '2026-11-25')).toBe(2 / 12);
    expect(occupancy([booking(1, day, 7 * 60, 9 * 60)], 1, day)).toBe(1 / 12);
  });
});

describe('formatOccupancy', () => {
  it('rounds to the percent', () => {
    expect(formatOccupancy(0)).toBe('0\u00a0%');
    expect(formatOccupancy(5 / 12)).toBe('42\u00a0%');
    expect(formatOccupancy(1)).toBe('100\u00a0%');
  });

  it('never shows 0 % for a booked room', () => {
    expect(formatOccupancy(0.001)).toBe('<\u00a01\u00a0%');
  });
});

describe('planningHref', () => {
  const today = '2026-11-26';

  it('links the day view, without date for today', () => {
    expect(planningHref('day', today, today)).toBe('/');
    expect(planningHref('day', '2026-11-24', today)).toBe('/?date=2026-11-24');
  });

  it('links the week view by its Monday, without date for the current week', () => {
    expect(planningHref('week', '2026-11-24', today)).toBe('/?view=week');
    expect(planningHref('week', '2026-12-03', today)).toBe('/?view=week&date=2026-11-30');
  });
});

describe('dayOfWeek', () => {
  it('opens today when it belongs to the week, its Monday otherwise', () => {
    expect(dayOfWeek('2026-11-23', '2026-11-26')).toBe('2026-11-26');
    expect(dayOfWeek('2026-11-30', '2026-11-26')).toBe('2026-11-30');
  });
});
