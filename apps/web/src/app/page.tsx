import { DayPlanning } from '@/components/planning/day-planning';
import { WeekPlanning } from '@/components/planning/week-planning';
import { isIsoDate, todayInParis } from '@/lib/paris-time';

/** Page du planning : lit la date (`?date=`, aujourd'hui par défaut) et la vue (`?view=week` pour la vue Semaine, sinon la vue Jour), puis affiche la vue choisie. */
export default async function PlanningPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string | string[]; view?: string | string[] }>;
}) {
  const { date, view } = await searchParams;
  const today = todayInParis();
  const day = typeof date === 'string' && isIsoDate(date) ? date : today;
  // Toute autre valeur de `view` retombe sur la vue Jour.
  return view === 'week' ? <WeekPlanning date={day} today={today} /> : <DayPlanning date={day} today={today} />;
}
