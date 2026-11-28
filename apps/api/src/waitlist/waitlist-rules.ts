import type { Booking } from '../bookings/booking.js';
import { overlaps } from '../bookings/booking-rules.js';
import type { WaitlistEntry, WaitlistEntryView } from './waitlist-entry.js';

/** Le premier inscrit a 30 minutes pour confirmer un créneau libéré. */
export const OFFER_MINUTES = 30;

const MINUTE = 60_000;

interface Slot {
  startsAt: string;
  endsAt: string;
}

const slotOf = ({ startsAt, endsAt }: Slot) => ({ startsAt: new Date(startsAt), endsAt: new Date(endsAt) });

const sameRoomOverlap = (a: Slot & { room: { id: number } }, b: Slot & { room: { id: number } }): boolean =>
  a.room.id === b.room.id && overlaps(slotOf(a), slotOf(b));

/** Fin de l'offre : 30 minutes après la libération du créneau, et au plus tard à son début. */
export function offerExpiresAt(entry: Pick<WaitlistEntry, 'offeredAt' | 'startsAt'>): Date | null {
  if (entry.offeredAt === null) return null;
  return new Date(Math.min(Date.parse(entry.offeredAt) + OFFER_MINUTES * MINUTE, Date.parse(entry.startsAt)));
}

/** L'offre faite à ce membre court encore. */
export function isLiveOffer(entry: WaitlistEntry, now: Date): boolean {
  const expiresAt = offerExpiresAt(entry);
  return entry.expiredAt === null && expiresAt !== null && expiresAt > now;
}

const isActiveAt = (booking: Booking, at: Date): boolean =>
  booking.cancelledAt === null || Date.parse(booking.cancelledAt) > at.getTime();

export interface QueueChange {
  kind: 'offer' | 'expire';
  entryId: number;
  at: Date;
}

/**
 * Fait avancer la liste d'attente jusqu'à `now` : les offres échues expirent, à leur échéance, et le créneau passe au
 * suivant à cet instant-là ; puis chaque inscrit dont le créneau est libre (ni réservé, ni proposé à un autre) reçoit
 * une offre. Les inscriptions sont servies dans l'ordre d'inscription.
 *
 * Calculé à la demande, sans tâche de fond : le résultat est celui qu'aurait donné un traitement en temps réel.
 * `open` : les inscriptions ouvertes, par ordre d'inscription ; `bookings` : les réservations qui peuvent les gêner.
 */
export function settleQueue(open: WaitlistEntry[], bookings: Booking[], now: Date): QueueChange[] {
  const entries = open.map((entry) => ({ ...entry }));
  const changes: QueueChange[] = [];

  const promote = (at: Date) => {
    const live = entries.filter((entry) => entry.offeredAt !== null && entry.expiredAt === null);
    for (const entry of entries) {
      if (entry.offeredAt !== null || new Date(entry.startsAt) <= at) continue;
      const taken = bookings.some((booking) => isActiveAt(booking, at) && sameRoomOverlap(entry, booking));
      const held = live.some((offer) => sameRoomOverlap(entry, offer));
      if (taken || held) continue;
      entry.offeredAt = at.toISOString();
      live.push(entry);
      changes.push({ kind: 'offer', entryId: entry.id, at });
    }
  };

  for (;;) {
    const due = entries
      .filter((entry) => entry.offeredAt !== null && entry.expiredAt === null)
      .map((entry) => ({ entry, expiresAt: offerExpiresAt(entry)! }))
      .filter(({ expiresAt }) => expiresAt <= now)
      .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())[0];
    if (!due) break;
    due.entry.expiredAt = due.expiresAt.toISOString();
    changes.push({ kind: 'expire', entryId: due.entry.id, at: due.expiresAt });
    promote(due.expiresAt);
  }
  promote(now);
  return changes;
}

/** Nombre d'inscrits avant celui-ci sur un créneau qui chevauche le sien, dans la même salle. */
function ahead(entries: WaitlistEntry[], entry: WaitlistEntry): number {
  const index = entries.findIndex((other) => other.id === entry.id);
  return entries.slice(0, index).filter((other) => sameRoomOverlap(entry, other)).length;
}

/**
 * Les inscriptions en cours d'un membre : celles dont le créneau n'a pas commencé, ni confirmées, ni retirées, ni
 * expirées. `open` est la liste d'attente déjà à jour, par ordre d'inscription.
 */
export function memberEntries(open: WaitlistEntry[], memberId: number, now: Date): WaitlistEntryView[] {
  const current = open.filter((entry) => entry.expiredAt === null && new Date(entry.startsAt) > now);
  return current
    .filter((entry) => entry.member.id === memberId)
    .map((entry) => {
      const live = isLiveOffer(entry, now);
      return {
        id: entry.id,
        room: entry.room,
        member: entry.member,
        title: entry.title,
        attendees: entry.attendees,
        startsAt: entry.startsAt,
        endsAt: entry.endsAt,
        createdAt: entry.createdAt,
        status: live ? 'offered' : 'waiting',
        offerExpiresAt: live ? offerExpiresAt(entry)!.toISOString() : null,
        position: 1 + ahead(current, entry),
      } satisfies WaitlistEntryView;
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
