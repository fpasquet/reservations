import { describe, expect, it } from 'vitest';
import type { Booking } from '../bookings/booking.js';
import { members } from '../testing/test-app.js';
import { cancellationLink, reminderEmail } from './reminder-email.js';

const booking = (overrides: Partial<Booking> = {}): Booking => ({
  id: 42,
  room: { id: 1, name: 'La Serre' },
  member: { id: 1, fullName: 'Camille Martin' },
  title: 'Point <hebdo>',
  attendees: null,
  // 9h30 – 11h00 à Paris, en novembre
  startsAt: '2026-11-03T08:30:00.000Z',
  endsAt: '2026-11-03T10:00:00.000Z',
  createdAt: '2026-11-01T08:00:00.000Z',
  cancelledAt: null,
  ...overrides,
});

describe('reminderEmail', () => {
  const email = reminderEmail(members[0]!, '2026-11-03', [booking()], 'http://localhost:3030');

  it('is sent to the member, about the day', () => {
    expect(email.to).toBe('camille@studio-ondes.fr');
    expect(email.subject).toBe('Rappel : vos réservations du mardi 3 novembre');
  });

  it('writes the first of the month as an ordinal', () => {
    const first = reminderEmail(members[0]!, '2026-12-01', [booking()], 'http://localhost:3030');
    expect(first.subject).toBe('Rappel : vos réservations du mardi 1er décembre');
  });

  it('gives the room, the hours in Paris, the title and the cancellation link', () => {
    expect(email.text).toContain('- 09h30 – 11h00 · La Serre · Point <hebdo>');
    expect(email.text).toContain('Annuler : http://localhost:3030/my-bookings?member=1&cancel=42');
    expect(email.html).toContain('Point &#60;hebdo&#62;');
    expect(email.html).toContain('href="http://localhost:3030/my-bookings?member=1&#38;cancel=42"');
  });
});

describe('cancellationLink', () => {
  it('builds the link from the app URL', () => {
    expect(cancellationLink('https://reservations.example.com/', booking({ id: 7 }))).toBe(
      'https://reservations.example.com/my-bookings?member=1&cancel=7',
    );
  });
});
