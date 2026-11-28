import type { BookingRequest } from '../bookings/booking.js';

/** Une inscription sur liste d'attente, telle qu'elle est gardée. */
export interface WaitlistEntry {
  id: number;
  room: { id: number; name: string };
  member: { id: number; fullName: string };
  title: string;
  attendees: number | null;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  /** Le créneau s'est libéré à cet instant : l'offre court à partir de là. */
  offeredAt: string | null;
  expiredAt: string | null;
  withdrawnAt: string | null;
  /** La réservation créée quand le membre a confirmé l'offre. */
  bookingId: number | null;
}

export type NewWaitlistEntry = BookingRequest & { memberId: number };

export type WaitlistStatus = 'waiting' | 'offered';

/** Une inscription en cours, telle que la voit le membre. */
export interface WaitlistEntryView {
  id: number;
  room: { id: number; name: string };
  member: { id: number; fullName: string };
  title: string;
  attendees: number | null;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  status: WaitlistStatus;
  /** Fin de l'offre, quand le créneau s'est libéré pour ce membre. */
  offerExpiresAt: string | null;
  /** Rang dans la file des inscrits sur un créneau qui chevauche celui-ci (1 = premier). */
  position: number;
}
