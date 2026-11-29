import { currentTime } from './clock';
import { parisDateTime, TIME_ZONE } from './paris-time';
import type { Booking } from './types';

// Les agendas qui ne connaissent pas le fuseau par son nom s'appuient sur cette définition (règles de l'UE depuis 1996).
const PARIS_TIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TIME_ZONE}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/** Texte échappé selon la RFC 5545 (antislash, point-virgule, virgule, retour à la ligne). */
function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Lignes de 75 octets au plus, sans couper un caractère : la suite commence par une espace. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const charSize = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (size + charSize > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += charSize;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** « 20261103T090000 », l'heure de Paris de cet instant. */
function parisLocal(instant: string): string {
  const { date, minutes } = parisDateTime(new Date(instant));
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.replace(/-/g, '')}T${pad(Math.floor(minutes / 60))}${pad(minutes % 60)}00`;
}

/** « 20261103T080000Z » */
function utcStamp(instant: Date): string {
  return `${instant.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

/** Le fichier iCalendar (.ics) d'une réservation : titre, salle, début et fin à l'heure de Paris. */
export function bookingToIcs(booking: Booking, now = currentTime()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//La Verrière//Réservations//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...PARIS_TIMEZONE,
    'BEGIN:VEVENT',
    `UID:booking-${booking.id}@reservations.la-verriere`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART;TZID=${TIME_ZONE}:${parisLocal(booking.startsAt)}`,
    `DTEND;TZID=${TIME_ZONE}:${parisLocal(booking.endsAt)}`,
    `SUMMARY:${escapeText(booking.title)}`,
    `LOCATION:${escapeText(`${booking.room.name}, La Verrière`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** Nom du fichier téléchargé : « reservation-2026-11-03-point-hebdo.ics ». */
export function icsFileName(booking: Booking): string {
  const { date } = parisDateTime(new Date(booking.startsAt));
  const slug = booking.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return `reservation-${date}${slug ? `-${slug}` : ''}.ics`;
}

/** Télécharge le fichier .ics de la réservation, depuis le navigateur. */
export function downloadIcs(booking: Booking): void {
  const blob = new Blob([bookingToIcs(booking)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = icsFileName(booking);
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
