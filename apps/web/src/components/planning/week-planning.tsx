'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type KeyboardEvent, useEffect, useRef } from 'react';
import { getDayPlanning, getRooms } from '@/lib/api';
import { messageFor } from '@/lib/error-messages';
import { formatDay, formatShortDay } from '@/lib/paris-time';
import { seatsLabel } from '@/lib/rooms';
import type { Booking, Room } from '@/lib/types';
import { useResource } from '@/lib/use-resource';
import { dayOfWeek, formatOccupancy, occupancy, planningHref, shiftWeek, weekDays } from '@/lib/week';
import { buttonClasses } from '../ui/button';
import { cn } from '../ui/cn';
import { EmptyState, ErrorState, LoadingLabel, Skeleton } from '../ui/feedback';
import { CalendarIcon } from '../ui/icons';
import { ViewSwitch } from './view-switch';
import { WeekNav } from './week-nav';

/** L'API ne sert qu'une journée à la fois : un appel par jour ; une réservation sur plusieurs jours n'est gardée qu'une fois. */
async function getWeekPlanning(days: string[]): Promise<Booking[]> {
  const lists = await Promise.all(days.map((day) => getDayPlanning(day)));
  return [...new Map(lists.flat().map((booking) => [booking.id, booking])).values()];
}

/** Affiche la vue Semaine du planning : une ligne par salle, une colonne par jour du lundi au vendredi, avec le taux d'occupation de chaque case ; un clic sur une case ouvre le planning de ce jour. */
export function WeekPlanning({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  const days = weekDays(date);
  const monday = days[0] ?? date;
  const friday = days.at(-1) ?? date;
  const rooms = useResource('rooms', () => getRooms());
  const bookings = useResource(`week:${monday}`, () => getWeekPlanning(days));
  const region = useRef<HTMLElement>(null);
  const keepFocus = useRef(false);

  // La grille est remplacée pendant le chargement : on garde le focus dans la vue pour enchaîner les semaines au clavier.
  useEffect(() => {
    if (!keepFocus.current) return;
    keepFocus.current = false;
    region.current?.focus();
  }, [monday]);

  function navigate(next: string) {
    router.push(planningHref('week', next, today), { scroll: false });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const weeks = event.key === 'PageUp' ? -1 : event.key === 'PageDown' ? 1 : 0;
    if (weeks === 0) return;
    event.preventDefault();
    keepFocus.current = true;
    navigate(shiftWeek(monday, weeks));
  }

  const error = rooms.status === 'error' ? rooms.error : bookings.error;
  const activeBookings = bookings.data?.filter((booking) => booking.cancelledAt === null) ?? [];
  const firstDay = dayOfWeek(monday, today);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Planning</h1>
          <p className="mt-1 text-ink-muted first-letter:uppercase">
            du {formatDay(monday, today)} au {formatDay(friday, today)}
          </p>
        </div>
        <ViewSwitch
          view="week"
          hrefs={{ day: planningHref('day', firstDay, today), week: planningHref('week', monday, today) }}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <WeekNav date={monday} today={today} onChange={navigate} />
        <p className="text-sm text-ink-subtle">Cliquez sur une case pour ouvrir le planning du jour.</p>
      </div>

      <section
        ref={region}
        tabIndex={-1}
        aria-label="Occupation de la semaine"
        aria-describedby="week-help"
        onKeyDown={onKeyDown}
        className="outline-none"
      >
        <p id="week-help" className="sr-only">
          Page précédente et Page suivante changent de semaine.
        </p>
        {error !== undefined ? (
          <ErrorState
            message={messageFor(error)}
            onRetry={() => {
              rooms.reload();
              bookings.reload();
            }}
          />
        ) : rooms.status !== 'ready' || bookings.status !== 'ready' ? (
          <WeekSkeleton />
        ) : rooms.data.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="size-6" />}
            title="Aucune salle pour l’instant"
            description="Les salles de l’espace apparaîtront ici dès qu’elles seront ouvertes à la réservation."
          />
        ) : activeBookings.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="size-6" />}
            title="Aucune réservation cette semaine"
            description="Toutes les salles sont libres du lundi au vendredi."
            action={
              <Link href={planningHref('day', firstDay, today)} className={buttonClasses()}>
                Réserver une salle
              </Link>
            }
          />
        ) : (
          <WeekGrid days={days} today={today} rooms={rooms.data} bookings={activeBookings} />
        )}
      </section>
    </div>
  );
}

function WeekGrid({
  days,
  today,
  rooms,
  bookings,
}: {
  days: string[];
  today: string;
  rooms: Room[];
  bookings: Booking[];
}) {
  return (
    <div className="isolate overflow-x-auto rounded-card border border-border bg-surface shadow-card">
      <table className="w-full min-w-md table-fixed border-collapse text-sm">
        <caption className="sr-only">
          Taux d’occupation des salles du {formatDay(days[0] ?? today, today)} au{' '}
          {formatDay(days.at(-1) ?? today, today)}
        </caption>
        <colgroup>
          <col className="w-(--spacing-room-column-compact) sm:w-(--spacing-room-column)" />
          {days.map((day) => (
            <col key={day} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-border text-xs text-ink-muted">
            <th
              scope="col"
              className="sticky left-0 z-4 border-r border-border bg-surface px-3 py-2.5 text-left font-medium sm:px-4"
            >
              Salle
            </th>
            {days.map((day) => {
              const isToday = day === today;
              return (
                <th
                  key={day}
                  scope="col"
                  aria-current={isToday ? 'date' : undefined}
                  className={cn('px-1.5 py-2.5 font-medium first-letter:uppercase', isToday && 'text-primary')}
                >
                  <abbr title={formatDay(day, today)} className="no-underline">
                    {formatShortDay(day)}
                  </abbr>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rooms.map((room) => (
            <tr key={room.id} className="border-b border-border last:border-b-0">
              <th
                scope="row"
                className="sticky left-0 z-4 border-r border-border bg-surface px-3 py-2 text-left font-normal sm:px-4"
              >
                <span className="flex items-center gap-2 font-medium">
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-pill"
                    style={{ backgroundColor: room.color }}
                  />
                  <span className="truncate">{room.name}</span>
                </span>
                <span className="block pl-4.5 text-xs text-ink-subtle">{seatsLabel(room.capacity)}</span>
              </th>
              {days.map((day) => {
                const rate = occupancy(bookings, room.id, day);
                const label = formatOccupancy(rate);
                return (
                  <td key={day} className={cn('p-1', day === today && 'bg-primary-soft/40')}>
                    <Link
                      href={planningHref('day', day, today)}
                      aria-label={`${room.name}, ${formatDay(day, today)} : ${label} occupée. Ouvrir le planning du jour`}
                      title={`Ouvrir le planning du ${formatDay(day, today)}`}
                      className="focus-ring flex h-14 flex-col justify-center gap-1.5 rounded-md px-2 hover:bg-surface-muted"
                    >
                      <span className={cn('tabular-nums', rate === 0 ? 'text-ink-subtle' : 'font-medium text-ink')}>
                        {label}
                      </span>
                      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-pill bg-surface-muted">
                        <span className="block h-full rounded-pill bg-primary" style={{ width: `${rate * 100}%` }} />
                      </span>
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WeekSkeleton() {
  return (
    <div className="rounded-card border border-border bg-surface p-4 shadow-card">
      <LoadingLabel>Chargement de la semaine…</LoadingLabel>
      <Skeleton className="mb-4 h-5 w-full" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex gap-2">
            <Skeleton className="h-12 w-28 shrink-0 sm:w-36" />
            {Array.from({ length: 5 }, (_, day) => (
              <Skeleton key={day} className="h-12 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
