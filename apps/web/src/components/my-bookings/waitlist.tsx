'use client';

import Link from 'next/link';
import { formatDay, formatMinutes, parisDateTime } from '@/lib/paris-time';
import type { WaitlistEntry } from '@/lib/types';
import { positionLabel, timeLeftLabel } from '@/lib/waitlist';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { ClockIcon } from '../ui/icons';

export function describeEntry(entry: WaitlistEntry): string {
  const start = parisDateTime(new Date(entry.startsAt));
  const end = parisDateTime(new Date(entry.endsAt));
  return `${entry.room.name}, ${formatDay(start.date)} de ${formatMinutes(start.minutes)} à ${formatMinutes(end.minutes)}`;
}

const expiryTime = (entry: WaitlistEntry) =>
  entry.offerExpiresAt ? formatMinutes(parisDateTime(new Date(entry.offerExpiresAt)).minutes) : '';

/** L'alerte des créneaux libérés à confirmer, en haut de « Mes réservations ». */
export function WaitlistOffers({
  offers,
  now,
  busyId,
  onConfirm,
  onDecline,
}: {
  offers: WaitlistEntry[];
  now: Date;
  busyId: number | null;
  onConfirm: (entry: WaitlistEntry) => void;
  onDecline: (entry: WaitlistEntry) => void;
}) {
  if (offers.length === 0) return null;
  return (
    <section aria-labelledby="waitlist-offers-title" className="flex flex-col gap-3">
      <h2 id="waitlist-offers-title" className="sr-only">
        Créneaux libérés à confirmer
      </h2>
      {offers.map((offer) => (
        <div
          key={offer.id}
          role="status"
          className="flex flex-col gap-3 rounded-card border border-warning bg-warning-soft p-4 sm:flex-row sm:items-center"
        >
          <ClockIcon className="hidden size-5 shrink-0 text-warning sm:block" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Un créneau s’est libéré pour vous : « {offer.title} »</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              <span className="first-letter:uppercase">{describeEntry(offer)}</span>. Confirmez avant{' '}
              {expiryTime(offer)} (encore {timeLeftLabel(offer, now)}), sinon il passe au membre suivant.
            </p>
          </div>
          <div className="flex gap-2 self-start sm:self-center">
            <Button variant="ghost" size="sm" onClick={() => onDecline(offer)} disabled={busyId === offer.id}>
              Laisser passer<span className="sr-only"> le créneau « {offer.title} »</span>
            </Button>
            <Button size="sm" onClick={() => onConfirm(offer)} disabled={busyId === offer.id}>
              {busyId === offer.id ? 'Confirmation…' : 'Confirmer la réservation'}
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

/** Une inscription dans l'onglet « Liste d'attente ». */
export function WaitlistItem({
  entry,
  now,
  busy,
  onConfirm,
  onLeave,
}: {
  entry: WaitlistEntry;
  now: Date;
  busy: boolean;
  onConfirm: () => void;
  onLeave: () => void;
}) {
  const start = parisDateTime(new Date(entry.startsAt));
  const end = parisDateTime(new Date(entry.endsAt));
  const offered = entry.status === 'offered';

  return (
    <li>
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-medium">{entry.title}</h3>
            {offered ? (
              <Badge tone="warning">À confirmer · {timeLeftLabel(entry, now)}</Badge>
            ) : (
              <Badge>{positionLabel(entry.position)} dans la file</Badge>
            )}
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            <span className="first-letter:uppercase">{formatDay(start.date)}</span>, {formatMinutes(start.minutes)} –{' '}
            {formatMinutes(end.minutes)} ·{' '}
            <Link
              href={`/rooms/${entry.room.id}?date=${start.date}`}
              className="focus-ring rounded-sm underline-offset-2 hover:underline"
            >
              {entry.room.name}
            </Link>
            {entry.attendees !== null &&
              ` · ${entry.attendees > 1 ? `${entry.attendees} participants` : '1 participant'}`}
          </p>
        </div>
        <div className="flex gap-2 self-start sm:self-center">
          <Button variant="secondary" size="sm" onClick={onLeave} disabled={busy}>
            Se désinscrire<span className="sr-only"> de « {entry.title} »</span>
          </Button>
          {offered && (
            <Button size="sm" onClick={onConfirm} disabled={busy}>
              Confirmer<span className="sr-only"> la réservation « {entry.title} »</span>
            </Button>
          )}
        </div>
      </Card>
    </li>
  );
}
