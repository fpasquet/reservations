import type { ClosedDay } from './types';

/** « Fermé · Jour de Noël » si l'espace est fermé ce jour-là, sinon null. */
export function closureLabel(closedDays: ClosedDay[], date: string): string | null {
  const closed = closedDays.find((day) => day.date === date);
  return closed ? `Fermé · ${closed.reason}` : null;
}
