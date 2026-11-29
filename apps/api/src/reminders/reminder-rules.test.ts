import { describe, expect, it } from 'vitest';
import type { Booking } from '../bookings/booking.js';
import { nextReminderAt, remindersByMember } from './reminder-rules.js';

let nextId = 1;
function booking(memberId: number, startsAt: string, endsAt: string, cancelledAt: string | null = null): Booking {
  return {
    id: nextId++,
    room: { id: 1, name: 'La Serre' },
    member: { id: memberId, fullName: `Membre ${memberId}` },
    title: 'Point',
    attendees: null,
    startsAt,
    endsAt,
    createdAt: '2026-11-01T10:00:00+01:00',
    cancelledAt,
  };
}

describe('remindersByMember', () => {
  it('groups the bookings of the day by member, by start time', () => {
    const late = booking(1, '2026-11-03T15:00:00+01:00', '2026-11-03T16:00:00+01:00');
    const early = booking(1, '2026-11-03T09:00:00+01:00', '2026-11-03T10:00:00+01:00');
    const other = booking(2, '2026-11-03T11:00:00+01:00', '2026-11-03T12:00:00+01:00');

    const reminders = remindersByMember([late, other, early], '2026-11-03');

    expect([...reminders.keys()]).toEqual([1, 2]);
    expect(reminders.get(1)).toEqual([early, late]);
    expect(reminders.get(2)).toEqual([other]);
  });

  it('leaves out cancelled bookings, and a member whose bookings are all cancelled', () => {
    const kept = booking(1, '2026-11-03T09:00:00+01:00', '2026-11-03T10:00:00+01:00');
    const cancelled = booking(1, '2026-11-03T11:00:00+01:00', '2026-11-03T12:00:00+01:00', '2026-11-02T08:00:00Z');
    const onlyCancelled = booking(2, '2026-11-03T11:00:00+01:00', '2026-11-03T12:00:00+01:00', '2026-11-02T08:00:00Z');

    const reminders = remindersByMember([kept, cancelled, onlyCancelled], '2026-11-03');

    expect(reminders.get(1)).toEqual([kept]);
    expect(reminders.has(2)).toBe(false);
  });

  it('keeps only the bookings that start that day in Paris', () => {
    // 23h30 UTC le 2 novembre : déjà le 3 à Paris.
    const parisMorning = booking(1, '2026-11-02T23:30:00Z', '2026-11-03T00:30:00Z');
    const dayBefore = booking(1, '2026-11-02T19:00:00+01:00', '2026-11-02T20:00:00+01:00');
    const dayAfter = booking(1, '2026-11-04T08:00:00+01:00', '2026-11-04T09:00:00+01:00');

    expect(remindersByMember([parisMorning, dayBefore, dayAfter], '2026-11-03').get(1)).toEqual([parisMorning]);
  });
});

describe('nextReminderAt', () => {
  it('is 18h00 in Paris the same day before 18h00', () => {
    expect(nextReminderAt(new Date('2026-11-02T09:00:00+01:00'))).toEqual(new Date('2026-11-02T18:00:00+01:00'));
  });

  it('is 18h00 the next day at or after 18h00', () => {
    expect(nextReminderAt(new Date('2026-11-02T18:00:00+01:00'))).toEqual(new Date('2026-11-03T18:00:00+01:00'));
    expect(nextReminderAt(new Date('2026-11-02T23:59:00+01:00'))).toEqual(new Date('2026-11-03T18:00:00+01:00'));
  });

  it('follows summer time', () => {
    expect(nextReminderAt(new Date('2026-07-01T10:00:00+02:00'))).toEqual(new Date('2026-07-01T18:00:00+02:00'));
  });

  it('stays at 18h00 across the daylight saving changes', () => {
    // Passage à l'heure d'hiver dans la nuit du 24 au 25 octobre 2026, à l'heure d'été le 29 mars 2026.
    expect(nextReminderAt(new Date('2026-10-24T19:00:00+02:00'))).toEqual(new Date('2026-10-25T18:00:00+01:00'));
    expect(nextReminderAt(new Date('2026-03-28T19:00:00+01:00'))).toEqual(new Date('2026-03-29T18:00:00+02:00'));
  });
});
