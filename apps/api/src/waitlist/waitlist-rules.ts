import { overlaps } from '../bookings/booking-rules.js';
import { DomainError } from '../shared/domain-error.js';
import type { WaitlistEntry } from './waitlist-entry.js';

/** Le premier inscrit a 30 minutes pour confirmer un créneau libéré. */
export const OFFER_MINUTES = 30;

interface RoomSlot {
  room: { id: number };
  startsAt: string;
  endsAt: string;
}

const MINUTE = 60_000;

const slotOf = (item: RoomSlot) => ({ startsAt: new Date(item.startsAt), endsAt: new Date(item.endsAt) });

/** Deux créneaux de la même salle se chevauchent. */
export function sameRoomOverlap(a: RoomSlot, b: RoomSlot): boolean {
  return a.room.id === b.room.id && overlaps(slotOf(a), slotOf(b));
}

/** Fin du délai de confirmation d'une proposition faite à `at`. */
export const offerExpiry = (at: Date): Date => new Date(at.getTime() + OFFER_MINUTES * MINUTE);

/** Le créneau est proposé au membre et le délai de confirmation court encore : la salle lui est réservée. */
export function isLiveOffer(entry: WaitlistEntry, now: Date): boolean {
  return entry.status === 'offered' && entry.offerExpiresAt !== null && new Date(entry.offerExpiresAt) > now;
}

/** Proposition dont le délai est écoulé sans confirmation. */
export function isExpiredOffer(entry: WaitlistEntry, now: Date): boolean {
  return entry.status === 'offered' && entry.offerExpiresAt !== null && new Date(entry.offerExpiresAt) <= now;
}

/**
 * Les inscriptions à prévenir : dans l'ordre d'inscription, chaque inscription en attente dont le créneau, à venir,
 * n'est plus pris par une réservation ni retenu pour un autre membre. `entries` est trié par ordre d'inscription ;
 * `bookings` ne contient que des réservations actives.
 */
export function entriesToOffer(entries: WaitlistEntry[], bookings: RoomSlot[], now: Date): WaitlistEntry[] {
  const held: RoomSlot[] = entries.filter((entry) => isLiveOffer(entry, now));
  const offered: WaitlistEntry[] = [];
  for (const entry of entries) {
    if (entry.status !== 'waiting' || new Date(entry.startsAt) <= now) continue;
    const taken = [...bookings, ...held].some((other) => sameRoomOverlap(entry, other));
    if (taken) continue;
    offered.push(entry);
    held.push(entry);
  }
  return offered;
}

function checkOwner(entry: WaitlistEntry, memberId: number): void {
  if (entry.member.id !== memberId) {
    throw new DomainError('NOT_YOUR_WAITLIST_ENTRY', 'only the member on the waitlist can do that');
  }
}

/** Seul le membre inscrit confirme, tant que le créneau lui est proposé et n'a pas commencé. */
export function checkConfirmation(entry: WaitlistEntry, memberId: number, now: Date): void {
  checkOwner(entry, memberId);
  if (!isLiveOffer(entry, now)) {
    throw new DomainError('NO_PENDING_OFFER', 'the slot is not offered to this waitlist entry');
  }
  if (new Date(entry.startsAt) <= now) {
    throw new DomainError('IN_THE_PAST', 'the slot has already started');
  }
}

/** Seul le membre inscrit se retire, tant que l'inscription est ouverte. */
export function checkWithdrawal(entry: WaitlistEntry, memberId: number): void {
  checkOwner(entry, memberId);
  if (entry.status !== 'waiting' && entry.status !== 'offered') {
    throw new DomainError('WAITLIST_ENTRY_CLOSED', 'the waitlist entry is closed');
  }
}
