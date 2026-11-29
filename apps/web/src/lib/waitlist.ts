import type { WaitlistEntry } from './types';

/** Le créneau est proposé au membre et le délai de confirmation court encore. */
export function isOfferOpen(entry: WaitlistEntry, now: Date): boolean {
  return entry.status === 'offered' && entry.offerExpiresAt !== null && new Date(entry.offerExpiresAt) > now;
}

/**
 * Les inscriptions à montrer : celles dont le créneau n'a pas commencé, les créneaux proposés d'abord, puis par heure
 * de début. Filtrées ici aussi, la page restant ouverte pendant que l'heure avance.
 */
export function visibleEntries(entries: WaitlistEntry[], now: Date): WaitlistEntry[] {
  return entries
    .filter((entry) => new Date(entry.startsAt) > now && (entry.status === 'waiting' || isOfferOpen(entry, now)))
    .sort((a, b) => Number(isOfferOpen(b, now)) - Number(isOfferOpen(a, now)) || a.startsAt.localeCompare(b.startsAt));
}
