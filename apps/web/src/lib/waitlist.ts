import type { WaitlistEntry } from './types';

/** Les créneaux libérés que le membre peut encore confirmer, du plus pressé au moins pressé. */
export function pendingOffers(entries: WaitlistEntry[], now: Date): WaitlistEntry[] {
  return entries
    .filter(
      (entry) => entry.status === 'offered' && entry.offerExpiresAt !== null && new Date(entry.offerExpiresAt) > now,
    )
    .sort((a, b) => (a.offerExpiresAt ?? '').localeCompare(b.offerExpiresAt ?? ''));
}

/** Les inscriptions encore utiles : celles dont le créneau n'a pas commencé, par heure de début. */
export function currentEntries(entries: WaitlistEntry[], now: Date): WaitlistEntry[] {
  return entries.filter((entry) => new Date(entry.startsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** « 12 min », le temps qui reste pour confirmer, arrondi à la minute supérieure. */
export function timeLeftLabel(entry: WaitlistEntry, now: Date): string {
  if (entry.offerExpiresAt === null) return '';
  const minutes = Math.max(0, Math.ceil((Date.parse(entry.offerExpiresAt) - now.getTime()) / 60_000));
  return `${minutes} min`;
}

/** « 1re », « 2e »… pour la place dans la file. */
export function positionLabel(position: number): string {
  return position === 1 ? '1re' : `${position}e`;
}
