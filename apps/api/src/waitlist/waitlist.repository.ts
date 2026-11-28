import type { NewWaitlistEntry, WaitlistEntry } from './waitlist-entry.js';

export const WAITLIST_REPOSITORY = Symbol('WAITLIST_REPOSITORY');

export interface WaitlistRepository {
  /**
   * Inscriptions ouvertes (ni confirmées, ni retirées, ni expirées) dont le créneau commence après `after`, ou dont
   * l'offre court encore ; par ordre d'inscription.
   */
  listOpen(after: Date): Promise<WaitlistEntry[]>;
  get(id: number): Promise<WaitlistEntry | null>;
  create(entry: NewWaitlistEntry): Promise<WaitlistEntry>;
  markOffered(id: number, at: Date): Promise<void>;
  markExpired(id: number, at: Date): Promise<void>;
  markWithdrawn(id: number, at: Date): Promise<WaitlistEntry>;
  markConfirmed(id: number, bookingId: number): Promise<void>;
}
