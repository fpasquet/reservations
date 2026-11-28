import type { Booking } from './types';

/** Les réservations d'un membre, à venir (de la plus proche à la plus lointaine) et passées (de la plus récente). */
export function splitByTime(bookings: Booking[], now: Date): { upcoming: Booking[]; past: Booking[] } {
  const upcoming = bookings
    .filter((booking) => new Date(booking.startsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = bookings
    .filter((booking) => !upcoming.includes(booking))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return { upcoming, past };
}

/** Le membre peut encore annuler : la réservation n'est ni annulée ni commencée. */
export function isCancellable(booking: Booking, now: Date): boolean {
  return booking.cancelledAt === null && new Date(booking.startsAt) > now;
}

/** L'annulation demandée par le lien du rappel par e-mail : /my-bookings?member=…&cancel=… */
export interface CancelLink {
  memberId: number;
  bookingId: number;
}

const positiveId = (value: string | string[] | undefined): number | null =>
  typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : null;

/** Lit le lien d'annulation dans les paramètres de la page ; null s'il est absent ou incomplet. */
export function parseCancelLink(params: { member?: string | string[]; cancel?: string | string[] }): CancelLink | null {
  const memberId = positiveId(params.member);
  const bookingId = positiveId(params.cancel);
  return memberId !== null && bookingId !== null ? { memberId, bookingId } : null;
}
