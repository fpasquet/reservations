'use client';

import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { cancelBooking, confirmWaitlistOffer, getMemberBookings, leaveWaitlist } from '@/lib/api';
import { isCancellable, splitByTime } from '@/lib/bookings';
import { messageFor } from '@/lib/error-messages';
import { formatDay, formatMinutes, parisDateTime } from '@/lib/paris-time';
import type { Booking, Member, WaitlistEntry } from '@/lib/types';
import { useNow } from '@/lib/use-now';
import { useResource } from '@/lib/use-resource';
import { useMemberWaitlist } from '@/lib/use-waitlist';
import { currentEntries, pendingOffers } from '@/lib/waitlist';
import { useMember } from '../member-context';
import { Badge } from '../ui/badge';
import { Button, buttonClasses } from '../ui/button';
import { Card } from '../ui/card';
import { Dialog } from '../ui/dialog';
import { EmptyState, ErrorState, LoadingLabel, Skeleton } from '../ui/feedback';
import { CalendarIcon, ClockIcon, UsersIcon } from '../ui/icons';
import { TabPanel, Tabs } from '../ui/tabs';
import { useToast } from '../ui/toast';
import { describeEntry, WaitlistItem, WaitlistOffers } from './waitlist';

type TabId = 'upcoming' | 'past' | 'waitlist';

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'Europe/Paris' });
const dayNumberFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', timeZone: 'Europe/Paris' });

function describe(booking: Booking): string {
  const start = parisDateTime(new Date(booking.startsAt));
  const end = parisDateTime(new Date(booking.endsAt));
  return `${booking.room.name}, ${formatDay(start.date)} de ${formatMinutes(start.minutes)} à ${formatMinutes(end.minutes)}`;
}

export function MyBookings() {
  const { member, members } = useMember();

  if (members.status === 'loading') return <ListSkeleton />;
  if (!member) {
    return (
      <Page>
        <EmptyState
          icon={<UsersIcon className="size-6" />}
          title="Qui êtes-vous ?"
          description="Choisissez votre nom en haut de la page, à côté de « Connecté en tant que », pour retrouver vos réservations."
        />
      </Page>
    );
  }
  return <MemberBookings key={member.id} member={member} />;
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mes réservations</h1>
          <p className="mt-1 text-ink-muted">Vos créneaux à venir, vos listes d’attente et votre historique.</p>
        </div>
        <Link href="/" className={buttonClasses({ variant: 'secondary' })}>
          <CalendarIcon />
          Voir le planning
        </Link>
      </div>
      {children}
    </div>
  );
}

function MemberBookings({ member }: { member: Member }) {
  const bookings = useResource(`member-bookings:${member.id}`, () => getMemberBookings(member.id));
  const now = useNow();
  const notify = useToast();
  const [tab, setTab] = useState<TabId>('upcoming');
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const waitlist = useMemberWaitlist(member.id);
  const [busyEntryId, setBusyEntryId] = useState<number | null>(null);

  if (bookings.status === 'loading') return <ListSkeleton />;
  if (bookings.status === 'error') {
    return (
      <Page>
        <ErrorState message={messageFor(bookings.error)} onRetry={bookings.reload} />
      </Page>
    );
  }

  const { upcoming, past } = splitByTime(bookings.data, now);
  const shown = tab === 'upcoming' ? upcoming : past;
  const entries = waitlist.status === 'ready' ? currentEntries(waitlist.data, now) : [];
  const offers = pendingOffers(entries, now);

  async function confirmOffer(entry: WaitlistEntry) {
    setBusyEntryId(entry.id);
    try {
      await confirmWaitlistOffer(member.id, entry.id);
      notify({ tone: 'success', title: 'Salle réservée', description: describeEntry(entry) });
      bookings.reload();
    } catch (error) {
      notify({ tone: 'danger', title: 'Confirmation impossible', description: messageFor(error) });
    } finally {
      setBusyEntryId(null);
      waitlist.refresh();
    }
  }

  async function leave(entry: WaitlistEntry) {
    setBusyEntryId(entry.id);
    try {
      await leaveWaitlist(member.id, entry.id);
      notify({ tone: 'success', title: 'Désinscription de la liste d’attente', description: describeEntry(entry) });
    } catch (error) {
      notify({ tone: 'danger', title: 'Désinscription impossible', description: messageFor(error) });
    } finally {
      setBusyEntryId(null);
      waitlist.refresh();
    }
  }

  async function confirmCancel() {
    if (!toCancel) return;
    setCancelling(true);
    try {
      await cancelBooking(member.id, toCancel.id);
      notify({ tone: 'success', title: 'Réservation annulée', description: describe(toCancel) });
      setToCancel(null);
      bookings.reload();
    } catch (error) {
      notify({ tone: 'danger', title: 'Annulation impossible', description: messageFor(error) });
    } finally {
      setCancelling(false);
    }
  }

  return (
    <Page>
      <WaitlistOffers
        offers={offers}
        now={now}
        busyId={busyEntryId}
        onConfirm={(entry) => void confirmOffer(entry)}
        onDecline={(entry) => void leave(entry)}
      />
      <div>
        <Tabs
          idPrefix="my-bookings"
          label="Mes réservations"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'upcoming', label: 'À venir', count: upcoming.length },
            { id: 'past', label: 'Passées', count: past.length },
            {
              id: 'waitlist',
              label: 'Liste d’attente',
              count: waitlist.status === 'ready' ? entries.length : undefined,
            },
          ]}
        />
        <TabPanel idPrefix="my-bookings" id={tab}>
          {tab === 'waitlist' ? (
            waitlist.status === 'loading' ? (
              <div className="flex flex-col gap-3">
                <LoadingLabel>Chargement de vos listes d’attente…</LoadingLabel>
                <Skeleton className="h-20 rounded-card" />
              </div>
            ) : waitlist.status === 'error' ? (
              <ErrorState message={messageFor(waitlist.error)} onRetry={waitlist.reload} />
            ) : entries.length === 0 ? (
              <EmptyState
                icon={<ClockIcon className="size-6" />}
                title="Aucune liste d’attente"
                description="Quand un créneau est déjà pris, inscrivez-vous sur sa liste d’attente depuis le formulaire de réservation : s’il se libère, vous aurez 30 minutes pour le confirmer."
              />
            ) : (
              <ul className="flex flex-col gap-3">
                {entries.map((entry) => (
                  <WaitlistItem
                    key={entry.id}
                    entry={entry}
                    now={now}
                    busy={busyEntryId === entry.id}
                    onConfirm={() => void confirmOffer(entry)}
                    onLeave={() => void leave(entry)}
                  />
                ))}
              </ul>
            )
          ) : shown.length === 0 ? (
            tab === 'upcoming' ? (
              <EmptyState
                icon={<CalendarIcon className="size-6" />}
                title="Aucune réservation à venir"
                description="Trouvez un créneau libre dans le planning et réservez en quelques secondes."
                action={
                  <Link href="/" className={buttonClasses()}>
                    Réserver une salle
                  </Link>
                }
              />
            ) : (
              <EmptyState icon={<ClockIcon className="size-6" />} title="Aucune réservation passée" />
            )
          ) : (
            <ul className="flex flex-col gap-3">
              {shown.map((booking) => (
                <BookingItem
                  key={booking.id}
                  booking={booking}
                  cancellable={isCancellable(booking, now)}
                  isToday={parisDateTime(new Date(booking.startsAt)).date === parisDateTime(now).date}
                  onCancel={() => setToCancel(booking)}
                />
              ))}
            </ul>
          )}
        </TabPanel>
      </div>

      <Dialog
        open={toCancel !== null}
        onClose={() => setToCancel(null)}
        size="sm"
        title="Annuler cette réservation ?"
        description={
          toCancel ? `${describe(toCancel)}. La salle redeviendra libre pour les autres membres.` : undefined
        }
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setToCancel(null)} autoFocus>
            Garder la réservation
          </Button>
          <Button variant="danger" onClick={() => void confirmCancel()} disabled={cancelling}>
            {cancelling ? 'Annulation…' : 'Annuler la réservation'}
          </Button>
        </div>
      </Dialog>
    </Page>
  );
}

function BookingItem({
  booking,
  cancellable,
  isToday,
  onCancel,
}: {
  booking: Booking;
  cancellable: boolean;
  isToday: boolean;
  onCancel: () => void;
}) {
  const start = new Date(booking.startsAt);
  const startTime = parisDateTime(start);
  const endTime = parisDateTime(new Date(booking.endsAt));
  const cancelled = booking.cancelledAt !== null;

  return (
    <li>
      <Card className={`flex gap-4 p-4 ${cancelled ? 'opacity-70' : ''}`}>
        <div
          aria-hidden="true"
          className="flex w-14 shrink-0 flex-col items-center justify-center rounded-control bg-surface-muted py-2"
        >
          <span className="text-xl leading-none font-semibold">{dayNumberFormat.format(start)}</span>
          <span className="mt-1 text-xs text-ink-muted uppercase">{monthFormat.format(start).replace('.', '')}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`truncate font-medium ${cancelled ? 'line-through' : ''}`}>{booking.title}</h2>
              {cancelled && <Badge tone="danger">Annulée</Badge>}
              {!cancelled && isToday && <Badge tone="primary">Aujourd’hui</Badge>}
            </div>
            <p className="mt-0.5 text-sm text-ink-muted">
              <span className="first-letter:uppercase">{formatDay(startTime.date)}</span>,{' '}
              {formatMinutes(startTime.minutes)} – {formatMinutes(endTime.minutes)} ·{' '}
              <Link
                href={`/rooms/${booking.room.id}?date=${startTime.date}`}
                className="focus-ring rounded-sm underline-offset-2 hover:underline"
              >
                {booking.room.name}
              </Link>
              {booking.attendees !== null &&
                ` · ${booking.attendees > 1 ? `${booking.attendees} participants` : '1 participant'}`}
            </p>
          </div>
          {cancellable && (
            <Button variant="secondary" size="sm" onClick={onCancel} className="self-start sm:self-center">
              Annuler<span className="sr-only"> la réservation « {booking.title} »</span>
            </Button>
          )}
        </div>
      </Card>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3">
      <LoadingLabel>Chargement de vos réservations…</LoadingLabel>
      <Skeleton className="mb-4 h-8 w-64" />
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton key={index} className="h-20 rounded-card" />
      ))}
    </div>
  );
}
