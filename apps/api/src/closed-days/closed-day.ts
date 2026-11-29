/** Une journée (YYYY-MM-DD, à Paris) où l'espace est fermé, et pourquoi (le nom du jour férié, par exemple). */
export interface ClosedDay {
  date: string;
  reason: string;
}
