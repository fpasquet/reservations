'use client';

import Link from 'next/link';
import { useState } from 'react';
import { confirmWaitlistEntry, getMemberWaitlist, withdrawWaitlistEntry } from '@/lib/api';
import { messageFor } from '@/lib/error-messages';
import { formatDay, formatMinutes, parisDateTime } from '@/lib/paris-time';
import type { Member, WaitlistEntry } from '@/lib/types';
import { useNow } from '@/lib/use-now';
import { useResource } from '@/lib/use-resource';
import { isOfferOpen, visibleEntries } from '@/lib/waitlist';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { ErrorState, LoadingLabel, Skeleton } from '../ui/feedback';
import { useToast } from '../ui/toast';

function describe(entry: WaitlistEntry): string {
  const start = parisDateTime(new Date(entry.startsAt));
  const end = parisDateTime(new Date(entry.endsAt));
  return `${entry.room.name}, ${formatDay(start.date)} de ${formatMinutes(start.minutes)} à ${formatMinutes(end.minutes)}`;
}

/** Les inscriptions du membre en liste d'attente ; un créneau libéré se confirme ici. Rien quand il n'y en a pas. */
export function WaitlistSection({ member, onBooked }: { member: Member; onBooked: () => void }) {
  const entries = useResource(`member-waitlist:${member.id}`, () => getMemberWaitlist(member.id));
  const now = useNow();
  const notify = useToast();
  const [busy, setBusy] = useState<number | null>(null);

  if (entries.status === 'loading') {
    return (
      <div className="flex flex-col gap-3">
        <LoadingLabel>Chargement de votre liste d’attente…</LoadingLabel>
        <Skeleton className="h-20 rounded-card" />
      </div>
    );
  }
  if (entries.status === 'error') {
    return <ErrorState message={messageFor(entries.error)} onRetry={entries.reload} />;
  }

  const shown = visibleEntries(entries.data, now);
  if (shown.length === 0) return null;

  async function confirm(entry: WaitlistEntry) {
    setBusy(entry.id);
    try {
      await confirmWaitlistEntry(member.id, entry.id);
      notify({ tone: 'success', title: 'Salle réservée', description: describe(entry) });
      onBooked();
    } catch (error) {
      notify({ tone: 'danger', title: 'Confirmation impossible', description: messageFor(error) });
    } finally {
      setBusy(null);
      entries.reload();
    }
  }

  async function withdraw(entry: WaitlistEntry) {
    setBusy(entry.id);
    try {
      await withdrawWaitlistEntry(member.id, entry.id);
      notify({ tone: 'success', title: 'Inscription retirée', description: describe(entry) });
    } catch (error) {
      notify({ tone: 'danger', title: 'Retrait impossible', description: messageFor(error) });
    } finally {
      setBusy(null);
      entries.reload();
    }
  }

  return (
    <section aria-labelledby="waitlist-title" className="flex flex-col gap-3">
      <div>
        <h2 id="waitlist-title" className="text-lg font-semibold">
          Liste d’attente
        </h2>
        <p className="text-sm text-ink-muted">
          Quand un créneau se libère, il est proposé au premier inscrit, qui a 30 minutes pour le confirmer.
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {shown.map((entry) => (
          <WaitlistItem
            key={entry.id}
            entry={entry}
            offered={isOfferOpen(entry, now)}
            busy={busy === entry.id}
            onConfirm={() => void confirm(entry)}
            onWithdraw={() => void withdraw(entry)}
          />
        ))}
      </ul>
    </section>
  );
}

function WaitlistItem({
  entry,
  offered,
  busy,
  onConfirm,
  onWithdraw,
}: {
  entry: WaitlistEntry;
  offered: boolean;
  busy: boolean;
  onConfirm: () => void;
  onWithdraw: () => void;
}) {
  const startTime = parisDateTime(new Date(entry.startsAt));
  const endTime = parisDateTime(new Date(entry.endsAt));
  const deadline = entry.offerExpiresAt ? parisDateTime(new Date(entry.offerExpiresAt)) : null;

  return (
    <li>
      <Card className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${offered ? 'border-success' : ''}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-medium">{entry.title}</h3>
            {offered ? <Badge tone="success">Créneau libéré</Badge> : <Badge>En attente</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            <span className="first-letter:uppercase">{formatDay(startTime.date)}</span>,{' '}
            {formatMinutes(startTime.minutes)} – {formatMinutes(endTime.minutes)} ·{' '}
            <Link
              href={`/rooms/${entry.room.id}?date=${startTime.date}`}
              className="focus-ring rounded-sm underline-offset-2 hover:underline"
            >
              {entry.room.name}
            </Link>
          </p>
          {offered && deadline && (
            <p className="mt-1 text-sm font-medium text-success">
              Le créneau vous est réservé : confirmez avant {formatMinutes(deadline.minutes)}.
            </p>
          )}
        </div>
        <div className="flex gap-2 self-start sm:self-center">
          {offered && (
            <Button size="sm" onClick={onConfirm} disabled={busy}>
              Confirmer<span className="sr-only"> la réservation « {entry.title} »</span>
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onWithdraw} disabled={busy}>
            Se retirer<span className="sr-only"> de la liste d’attente « {entry.title} »</span>
          </Button>
        </div>
      </Card>
    </li>
  );
}
