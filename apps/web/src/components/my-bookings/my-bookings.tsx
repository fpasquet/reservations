'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { cancelBooking, getMemberBookings } from '@/lib/api';
import { type CancelLink, isCancellable, splitByTime } from '@/lib/bookings';
import { messageFor } from '@/lib/error-messages';
import { formatDay, formatMinutes, parisDateTime } from '@/lib/paris-time';
import type { Booking, Member } from '@/lib/types';
import { useNow } from '@/lib/use-now';
import { useResource } from '@/lib/use-resource';
import { useMember } from '../member-context';
import { Badge } from '../ui/badge';
import { Button, buttonClasses } from '../ui/button';
import { Card } from '../ui/card';
import { Dialog } from '../ui/dialog';
import { EmptyState, ErrorState, LoadingLabel, Skeleton } from '../ui/feedback';
import { CalendarIcon, ClockIcon, UsersIcon } from '../ui/icons';
import { TabPanel, Tabs } from '../ui/tabs';
import { useToast } from '../ui/toast';

type TabId = 'upcoming' | 'past';

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'Europe/Paris' });
const dayNumberFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', timeZone: 'Europe/Paris' });

function describe(booking: Booking): string {
  const start = parisDateTime(new Date(booking.startsAt));
  const end = parisDateTime(new Date(booking.endsAt));
  return `${booking.room.name}, ${formatDay(start.date)} de ${formatMinutes(start.minutes)} à ${formatMinutes(end.minutes)}`;
}

export function MyBookings({ cancelLink = null }: { cancelLink?: CancelLink | null }) {
  const { member, members, selectMember } = useMember();
  const linkedMember = cancelLink ? members.data?.find((candidate) => candidate.id === cancelLink.memberId) : undefined;

  // Pas encore d'authentification : le lien du rappel désigne le membre à qui il a été envoyé.
  useEffect(() => {
    if (linkedMember && member?.id !== linkedMember.id) selectMember(linkedMember.id);
  }, [linkedMember, member, selectMember]);

  if (members.status === 'loading' || (linkedMember && member?.id !== linkedMember.id)) return <ListSkeleton />;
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
  return (
    <MemberBookings
      key={member.id}
      member={member}
      cancelId={cancelLink?.memberId === member.id ? cancelLink.bookingId : null}
    />
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mes réservations</h1>
          <p className="mt-1 text-ink-muted">Vos créneaux à venir et votre historique.</p>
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

function MemberBookings({ member, cancelId }: { member: Member; cancelId: number | null }) {
  const bookings = useResource(`member-bookings:${member.id}`, () => getMemberBookings(member.id));
  const now = useNow();
  const notify = useToast();
  const router = useRouter();
  const [tab, setTab] = useState<TabId>('upcoming');
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  // Le lien d'annulation du rappel ouvre la confirmation dès que les réservations sont chargées, pendant le rendu
  // (pas d'effet en cascade) ; il ne sert qu'une fois.
  const [pendingCancelId, setPendingCancelId] = useState(cancelId);
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  if (pendingCancelId !== null && bookings.data) {
    setPendingCancelId(null);
    const booking = bookings.data.find((candidate) => candidate.id === pendingCancelId);
    if (booking && isCancellable(booking, now)) setToCancel(booking);
    else
      setLinkProblem(
        booking
          ? `${describe(booking)} : la réservation est déjà annulée ou a commencé.`
          : 'Cette réservation est introuvable.',
      );
  }

  useEffect(() => {
    if (linkProblem) notify({ tone: 'danger', title: 'Annulation impossible', description: linkProblem });
  }, [linkProblem, notify]);

  // L'adresse quitte les paramètres du lien : un rechargement de la page ne rouvre pas la confirmation.
  useEffect(() => {
    if (cancelId !== null) router.replace('/my-bookings', { scroll: false });
  }, [cancelId, router]);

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
      <div>
        <Tabs
          idPrefix="my-bookings"
          label="Mes réservations"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'upcoming', label: 'À venir', count: upcoming.length },
            { id: 'past', label: 'Passées', count: past.length },
          ]}
        />
        <TabPanel idPrefix="my-bookings" id={tab}>
          {shown.length === 0 ? (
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
