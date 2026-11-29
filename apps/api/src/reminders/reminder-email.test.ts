import { describe, expect, it } from 'vitest';
import type { Booking } from '../bookings/booking.js';
import type { Member } from '../members/member.js';
import { reminderEmail } from './reminder-email.js';

const member: Member = { id: 1, fullName: 'Camille Martin', email: 'camille@studio-ondes.fr', company: 'Studio Ondes' };

const booking = (id: number, room: string, title: string, startsAt: string, endsAt: string): Booking => ({
  id,
  room: { id, name: room },
  member: { id: 1, fullName: 'Camille Martin' },
  title,
  attendees: null,
  startsAt,
  endsAt,
  createdAt: '2026-11-01T10:00:00Z',
  cancelledAt: null,
});

const bookings = [
  booking(1, 'La Serre', 'Point équipe', '2026-11-03T08:00:00Z', '2026-11-03T09:30:00Z'),
  booking(2, 'Atelier', 'Atelier <client>', '2026-11-03T13:00:00Z', '2026-11-03T15:00:00Z'),
];

describe('reminderEmail', () => {
  const email = reminderEmail(member, '2026-11-03', bookings, 'http://localhost:3030/');

  it('is sent to the member, with the day in the subject', () => {
    expect(email.to).toEqual({ name: 'Camille Martin', address: 'camille@studio-ondes.fr' });
    expect(email.subject).toBe('Rappel : vos 2 réservations de demain, mardi 3 novembre 2026');
  });

  it('lists room, Paris times and title of each booking, and the cancellation link', () => {
    expect(email.text).toContain('- 9h00 – 10h30 · La Serre · Point équipe');
    expect(email.text).toContain('- 14h00 – 16h00 · Atelier · Atelier <client>');
    expect(email.text).toContain('http://localhost:3030/my-bookings');
    expect(email.html).toContain('<strong>9h00 – 10h30</strong> · La Serre · Point équipe');
    expect(email.html).toContain('<a href="http://localhost:3030/my-bookings">');
  });

  it('escapes the titles in HTML', () => {
    expect(email.html).toContain('Atelier &#60;client&#62;');
    expect(email.html).not.toContain('<client>');
  });

  it('speaks of a single booking in the singular', () => {
    const single = reminderEmail(member, '2026-11-03', bookings.slice(0, 1), 'http://localhost:3030');
    expect(single.subject).toBe('Rappel : votre réservation de demain, mardi 3 novembre 2026');
  });
});
