import { describe, expect, it } from 'vitest';
import { bookingToIcs, icsFileName } from './calendar';
import type { Booking } from './types';

const booking: Booking = {
  id: 42,
  room: { id: 3, name: 'Atelier' },
  member: { id: 1, fullName: 'Camille Martin' },
  title: 'Point hebdo',
  attendees: 4,
  startsAt: '2026-11-03T08:00:00.000Z',
  endsAt: '2026-11-03T09:30:00.000Z',
  createdAt: '2026-10-28T10:00:00.000Z',
  cancelledAt: null,
};
const now = new Date('2026-10-30T14:05:00.000Z');

const unfold = (ics: string) => ics.replace(/\r\n /g, '');
const linesOf = (ics: string) => unfold(ics).split('\r\n');

describe('bookingToIcs', () => {
  it('describes the booking as an event in Paris time', () => {
    const lines = linesOf(bookingToIcs(booking, now));
    expect(lines).toContain('DTSTART;TZID=Europe/Paris:20261103T090000');
    expect(lines).toContain('DTEND;TZID=Europe/Paris:20261103T103000');
    expect(lines).toContain('SUMMARY:Point hebdo');
    expect(lines).toContain('LOCATION:Atelier\\, La Verrière');
    expect(lines).toContain('UID:booking-42@reservations.la-verriere');
    expect(lines).toContain('DTSTAMP:20261030T140500Z');
  });

  it('uses summer time in summer', () => {
    const lines = linesOf(
      bookingToIcs({ ...booking, startsAt: '2026-06-03T07:00:00Z', endsAt: '2026-06-03T08:00:00+00:00' }, now),
    );
    expect(lines).toContain('DTSTART;TZID=Europe/Paris:20260603T090000');
    expect(lines).toContain('DTEND;TZID=Europe/Paris:20260603T100000');
  });

  it('defines the Paris time zone and wraps the event in a calendar', () => {
    const ics = bookingToIcs(booking, now);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
    expect(linesOf(ics)).toContain('TZID:Europe/Paris');
  });

  it('escapes special characters of the title', () => {
    const lines = linesOf(bookingToIcs({ ...booking, title: 'Bilan; budget, ventes\\2026' }, now));
    expect(lines).toContain('SUMMARY:Bilan\\; budget\\, ventes\\\\2026');
  });

  it('folds lines longer than 75 bytes', () => {
    const ics = bookingToIcs({ ...booking, title: 'Réunion '.repeat(20).trim() }, now);
    const encoder = new TextEncoder();
    for (const line of ics.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    expect(linesOf(ics)).toContain(`SUMMARY:${'Réunion '.repeat(20).trim()}`);
  });
});

describe('icsFileName', () => {
  it('names the file after the day and the title', () => {
    expect(icsFileName(booking)).toBe('reservation-2026-11-03-point-hebdo.ics');
    expect(icsFileName({ ...booking, title: 'Révision : ça marche ?' })).toBe(
      'reservation-2026-11-03-revision-ca-marche.ics',
    );
    expect(icsFileName({ ...booking, title: '!!!' })).toBe('reservation-2026-11-03.ics');
  });
});
