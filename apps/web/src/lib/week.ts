import { addDays } from './paris-time';
import { CLOSING_TIME, OPENING_TIME, type Span, spanOn } from './schedule';
import type { Booking } from './types';

/** Jours ouvrés affichés par la vue Semaine : du lundi au vendredi. */
export const WEEK_LENGTH = 5;

/** 0 pour lundi … 6 pour dimanche. */
function weekdayIndex(date: string): number {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/**
 * Le lundi de la semaine affichée pour ce jour. Le samedi et le dimanche ouvrent la semaine qui suit :
 * l'espace est fermé le week-end, la semaine utile est la prochaine.
 */
export function weekStart(date: string): string {
  const index = weekdayIndex(date);
  return index >= WEEK_LENGTH ? addDays(date, 7 - index) : addDays(date, -index);
}

/** Du lundi au vendredi de la semaine affichée pour ce jour. */
export function weekDays(date: string): string[] {
  const monday = weekStart(date);
  return Array.from({ length: WEEK_LENGTH }, (_, index) => addDays(monday, index));
}

/** Le lundi de la semaine précédente (-1) ou suivante (+1). */
export function shiftWeek(date: string, weeks: number): string {
  return addDays(weekStart(date), weeks * 7);
}

/** Durée couverte par des intervalles, les chevauchements comptés une seule fois. */
function coveredMinutes(spans: Span[]): number {
  const sorted = [...spans].sort((a, b) => a.from - b.from);
  let total = 0;
  let cursor = -Infinity;
  for (const { from, to } of sorted) {
    const start = Math.max(from, cursor);
    if (to > start) total += to - start;
    cursor = Math.max(cursor, to);
  }
  return total;
}

/** Part des horaires d'ouverture de ce jour réservée dans cette salle, de 0 à 1 ; les annulations ne comptent pas. */
export function occupancy(bookings: Booking[], roomId: number, date: string): number {
  const spans = bookings
    .filter((booking) => booking.room.id === roomId && booking.cancelledAt === null)
    .flatMap((booking) => spanOn(booking, date) ?? []);
  return coveredMinutes(spans) / (CLOSING_TIME - OPENING_TIME);
}

/** « 45 % » : arrondi à l'unité, sans afficher 0 % pour une salle à peine réservée. */
export function formatOccupancy(rate: number): string {
  const percent = Math.round(rate * 100);
  return `${rate > 0 && percent === 0 ? '<\u00a01' : percent}\u00a0%`;
}

export type PlanningView = 'day' | 'week';

/** L'adresse du planning : la vue Jour par défaut, la date omise quand c'est aujourd'hui ou la semaine en cours. */
export function planningHref(view: PlanningView, date: string, today: string): string {
  if (view === 'day') return date === today ? '/' : `/?date=${date}`;
  const monday = weekStart(date);
  return monday === weekStart(today) ? '/?view=week' : `/?view=week&date=${monday}`;
}

/** Le jour ouvert quand on quitte la vue Semaine : aujourd'hui s'il en fait partie, sinon son lundi. */
export function dayOfWeek(date: string, today: string): string {
  return weekDays(date).includes(today) ? today : weekStart(date);
}
