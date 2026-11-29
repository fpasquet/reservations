import type { ClosedDay } from './types';

/** Ce qu'affiche le planning un jour de fermeture : « Fermé · Armistice ». */
export const closedDayLabel = (closure: ClosedDay) => `Fermé · ${closure.reason}`;
