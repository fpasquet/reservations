import Link from 'next/link';
import type { PlanningView } from '@/lib/week';
import { cn } from '../ui/cn';

const VIEWS: { id: PlanningView; label: string }[] = [
  { id: 'day', label: 'Jour' },
  { id: 'week', label: 'Semaine' },
];

/** Bascule entre la vue Jour et la vue Semaine : deux liens, pour que chaque vue ait son adresse. */
export function ViewSwitch({ view, hrefs }: { view: PlanningView; hrefs: Record<PlanningView, string> }) {
  return (
    <nav
      aria-label="Affichage du planning"
      className="inline-flex rounded-control border border-border-strong bg-surface p-0.5"
    >
      {VIEWS.map(({ id, label }) => {
        const active = id === view;
        return (
          <Link
            key={id}
            href={hrefs[id]}
            scroll={false}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'focus-ring inline-flex h-8 items-center rounded-[calc(var(--radius-control)-2px)] px-3 text-sm font-medium',
              active ? 'bg-primary text-primary-ink' : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
