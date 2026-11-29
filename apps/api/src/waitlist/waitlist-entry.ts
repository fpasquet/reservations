import type { BookingRequest } from '../bookings/booking.js';

export type WaitlistStatus = 'waiting' | 'offered' | 'confirmed' | 'expired' | 'withdrawn';

/** Inscription d'un membre sur un créneau déjà pris, dans l'ordre d'arrivée. */
export interface WaitlistEntry {
  id: number;
  room: { id: number; name: string };
  member: { id: number; fullName: string };
  title: string;
  attendees: number | null;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  status: WaitlistStatus;
  /** Le créneau s'est libéré : le membre a jusqu'à cet instant pour confirmer. */
  offerExpiresAt: string | null;
  /** La réservation créée à la confirmation. */
  bookingId: number | null;
}

export interface NewWaitlistEntry extends BookingRequest {
  memberId: number;
}
