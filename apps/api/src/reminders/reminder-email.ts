import type { Booking } from '../bookings/booking.js';
import type { Member } from '../members/member.js';
import { parisDateTime } from '../shared/paris-time.js';
import type { EmailMessage } from './mailer.js';

const dayFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** « 9h00 », comme dans l'interface. */
function formatTime(instant: string): string {
  const { minutes } = parisDateTime(new Date(instant));
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
}

/** « mardi 3 novembre 2026 » pour une date YYYY-MM-DD. */
const formatDay = (date: string) => dayFormat.format(new Date(`${date}T00:00:00Z`));

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Le rappel envoyé la veille à un membre : ses réservations de `date` (heure de Paris), et le lien d'annulation. */
export function reminderEmail(member: Member, date: string, bookings: Booking[], appUrl: string): EmailMessage {
  const day = formatDay(date);
  const cancelUrl = `${appUrl.replace(/\/+$/, '')}/my-bookings`;
  const lines = bookings.map((booking) => ({
    slot: `${formatTime(booking.startsAt)} – ${formatTime(booking.endsAt)}`,
    room: booking.room.name,
    title: booking.title,
  }));
  const count = bookings.length > 1 ? `vos ${bookings.length} réservations` : 'votre réservation';

  const text = [
    `Bonjour ${member.fullName},`,
    '',
    `Voici ${count} de demain, ${day} :`,
    '',
    ...lines.map((line) => `- ${line.slot} · ${line.room} · ${line.title}`),
    '',
    `Un empêchement ? Annulez depuis Mes réservations : ${cancelUrl}`,
    '',
    'À demain à La Verrière !',
  ].join('\n');

  const html = [
    `<p>Bonjour ${escapeHtml(member.fullName)},</p>`,
    `<p>Voici ${count} de demain, ${escapeHtml(day)} :</p>`,
    '<ul>',
    ...lines.map(
      (line) =>
        `<li><strong>${escapeHtml(line.slot)}</strong> · ${escapeHtml(line.room)} · ${escapeHtml(line.title)}</li>`,
    ),
    '</ul>',
    `<p>Un empêchement ? <a href="${escapeHtml(cancelUrl)}">Annulez depuis Mes réservations</a>.</p>`,
    '<p>À demain à La Verrière !</p>',
  ].join('\n');

  return {
    to: { name: member.fullName, address: member.email },
    subject: `Rappel : ${count} de demain, ${day}`,
    text,
    html,
  };
}
