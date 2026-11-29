import type { Booking } from '../bookings/booking.js';
import { nextDate, parisDateTime, parisInstant } from '../shared/paris-time.js';

/** Heure d'envoi des rappels, la veille, en minutes depuis minuit (heure de Paris). */
export const REMINDER_TIME = 18 * 60;

/**
 * Les réservations à rappeler pour cette journée de Paris, regroupées par membre (un seul e-mail par membre) :
 * celles qui commencent ce jour-là, sans les annulées, par heure de début.
 */
export function remindersByMember(bookings: Booking[], date: string): Map<number, Booking[]> {
  const byMember = new Map<number, Booking[]>();
  const due = bookings
    .filter((booking) => booking.cancelledAt === null && parisDateTime(new Date(booking.startsAt)).date === date)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const booking of due) {
    const memberBookings = byMember.get(booking.member.id) ?? [];
    memberBookings.push(booking);
    byMember.set(booking.member.id, memberBookings);
  }
  return byMember;
}

/** Le prochain envoi des rappels strictement après cet instant : 18h00 à Paris, aujourd'hui ou demain. */
export function nextReminderAt(now: Date): Date {
  const today = parisDateTime(now).date;
  const todayAt = parisInstant(today, REMINDER_TIME);
  return todayAt > now ? todayAt : parisInstant(nextDate(today), REMINDER_TIME);
}
