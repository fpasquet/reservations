'use client';

import { shiftWeek, weekStart } from '@/lib/week';
import { Button } from '../ui/button';
import { ChevronLeftIcon, ChevronRightIcon } from '../ui/icons';

/** Semaine précédente, semaine suivante, semaine en cours. */
export function WeekNav({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-control border border-border-strong bg-surface">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Semaine précédente"
          aria-keyshortcuts="PageUp"
          onClick={() => onChange(shiftWeek(date, -1))}
        >
          <ChevronLeftIcon className="size-5" />
        </Button>
        <span aria-hidden="true" className="w-px bg-border" />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Semaine suivante"
          aria-keyshortcuts="PageDown"
          onClick={() => onChange(shiftWeek(date, 1))}
        >
          <ChevronRightIcon className="size-5" />
        </Button>
      </div>
      <Button variant="secondary" onClick={() => onChange(today)} disabled={weekStart(date) === weekStart(today)}>
        Cette semaine
      </Button>
    </div>
  );
}
