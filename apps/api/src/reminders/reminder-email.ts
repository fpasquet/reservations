import type { Booking } from '../bookings/booking.js';
import type { Member } from '../members/member.js';
import { TIME_ZONE } from '../shared/paris-time.js';
import type { Email } from './mailer.js';

const dayFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const timeFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });

const formatTime = (iso: string) => timeFormat.format(new Date(iso)).replace(':', 'h');

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Le lien qui ouvre l'annulation de la réservation dans « Mes réservations », au nom du membre. */
export function cancellationLink(appUrl: string, booking: Booking): string {
  const url = new URL('/my-bookings', appUrl);
  url.searchParams.set('member', String(booking.member.id));
  url.searchParams.set('cancel', String(booking.id));
  return url.toString();
}

/** Le récapitulatif des réservations d'un membre pour une journée (YYYY-MM-DD), triées par heure de début. */
export function reminderEmail(member: Member, date: string, bookings: Booking[], appUrl: string): Email {
  // « mardi 1er décembre » : le premier du mois s'écrit en ordinal.
  const day = dayFormat.format(new Date(`${date}T12:00:00Z`)).replace(/ 1 /, ' 1er ');
  const sorted = [...bookings].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const items = sorted.map((booking) => ({
    room: booking.room.name,
    hours: `${formatTime(booking.startsAt)} – ${formatTime(booking.endsAt)}`,
    title: booking.title,
    cancel: cancellationLink(appUrl, booking),
  }));
  const intro =
    items.length > 1
      ? `Vous avez ${items.length} réservations demain, ${day} :`
      : `Vous avez une réservation demain, ${day} :`;

  const text = [
    `Bonjour ${member.fullName},`,
    '',
    intro,
    '',
    ...items.flatMap((item) => [`- ${item.hours} · ${item.room} · ${item.title}`, `  Annuler : ${item.cancel}`]),
    '',
    'Un empêchement ? Annulez avant le début du créneau pour libérer la salle.',
    '',
    'La Verrière',
  ].join('\n');

  const html = `<p>Bonjour ${escapeHtml(member.fullName)},</p>
<p>${escapeHtml(intro)}</p>
<ul>
${items
  .map(
    (item) =>
      `  <li><strong>${escapeHtml(item.hours)}</strong> · ${escapeHtml(item.room)} · ${escapeHtml(item.title)}` +
      ` — <a href="${escapeHtml(item.cancel)}">Annuler</a></li>`,
  )
  .join('\n')}
</ul>
<p>Un empêchement ? Annulez avant le début du créneau pour libérer la salle.</p>
<p>La Verrière</p>`;

  return { to: member.email, subject: `Rappel : vos réservations du ${day}`, text, html };
}
