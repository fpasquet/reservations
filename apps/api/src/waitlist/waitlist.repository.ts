import type { NewWaitlistEntry, WaitlistEntry } from './waitlist-entry.js';

export const WAITLIST_REPOSITORY = Symbol('WAITLIST_REPOSITORY');

export interface WaitlistRepository {
  create(entry: NewWaitlistEntry): Promise<WaitlistEntry>;
  get(id: number): Promise<WaitlistEntry | null>;
  /** Inscriptions en attente ou proposées dont le créneau commence après `after`, par ordre d'inscription. */
  listOpen(after: Date): Promise<WaitlistEntry[]>;
  /** Inscriptions en attente ou proposées d'un membre dont le créneau commence après `after`, par heure de début. */
  listOpenByMember(memberId: number, after: Date): Promise<WaitlistEntry[]>;
  /** Le créneau s'est libéré : l'inscription est proposée au membre jusqu'à `expiresAt`. */
  offer(id: number, at: Date, expiresAt: Date): Promise<WaitlistEntry>;
  /** Clôt l'inscription ; `bookingId` est la réservation créée à la confirmation. */
  close(
    id: number,
    status: 'confirmed' | 'expired' | 'withdrawn',
    at: Date,
    bookingId?: number,
  ): Promise<WaitlistEntry>;
}
