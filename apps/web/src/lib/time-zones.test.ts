import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formatMinutes, parisDateTime, parisInstant, todayInParis } from './paris-time';
import { agenda, slotStarts, spanOn } from './schedule';

// Instants tels que l'API les renvoie (ISO 8601 en UTC), écrits à la main pour ne pas dépendre de parisInstant.
const springForward = {
  date: '2026-03-29',
  opening: '2026-03-29T06:00:00.000Z',
  closing: '2026-03-29T18:00:00.000Z',
  // 10h00 – 11h30 à Paris, heure d'été (UTC+2)
  booking: { startsAt: '2026-03-29T08:00:00.000Z', endsAt: '2026-03-29T09:30:00.000Z' },
};
const fallBack = {
  date: '2026-10-25',
  opening: '2026-10-25T07:00:00.000Z',
  closing: '2026-10-25T19:00:00.000Z',
  // 10h00 – 11h30 à Paris, heure d'hiver (UTC+1)
  booking: { startsAt: '2026-10-25T09:00:00.000Z', endsAt: '2026-10-25T10:30:00.000Z' },
};

function checkDstDays() {
  describe.each([
    ['spring forward', springForward],
    ['fall back', fallBack],
  ])('on the %s Sunday', (_, day) => {
    it('shows the half hours from 8h00 to 20h00', () => {
      const starts = slotStarts();
      expect(starts).toHaveLength(24);
      expect(formatMinutes(starts[0] ?? 0)).toBe('8h00');
      expect(formatMinutes((starts.at(-1) ?? 0) + 30)).toBe('20h00');
    });

    it('turns 8h00 and 20h00 into the right instants', () => {
      expect(parisInstant(day.date, 8 * 60).toISOString()).toBe(day.opening);
      expect(parisInstant(day.date, 20 * 60).toISOString()).toBe(day.closing);
    });

    it('places a booking at its Paris time', () => {
      expect(spanOn(day.booking, day.date)).toEqual({ from: 600, to: 690 });
      expect(spanOn(day.booking, '2026-03-28')).toBeNull();
    });

    it('places bookings at opening and closing time', () => {
      const first = { startsAt: day.opening, endsAt: parisInstant(day.date, 9 * 60).toISOString() };
      const last = { startsAt: parisInstant(day.date, 19 * 60).toISOString(), endsAt: day.closing };
      expect(spanOn(first, day.date)).toEqual({ from: 480, to: 540 });
      expect(spanOn(last, day.date)).toEqual({ from: 1140, to: 1200 });
    });

    it('lays out the day around the booking', () => {
      const span = spanOn(day.booking, day.date);
      expect(span).not.toBeNull();
      expect(agenda([{ span: span!, booking: 'b' }])).toEqual([
        { kind: 'free', from: 480, to: 600 },
        { kind: 'booking', from: 600, to: 690, booking: 'b' },
        { kind: 'free', from: 690, to: 1200 },
      ]);
    });
  });

  it('reads the hours around the change itself', () => {
    expect(parisDateTime(new Date('2026-03-29T00:59:00Z'))).toEqual({ date: '2026-03-29', minutes: 119 });
    expect(parisDateTime(new Date('2026-03-29T01:00:00Z'))).toEqual({ date: '2026-03-29', minutes: 180 });
    expect(parisDateTime(new Date('2026-10-25T00:59:00Z'))).toEqual({ date: '2026-10-25', minutes: 179 });
    expect(parisDateTime(new Date('2026-10-25T01:00:00Z'))).toEqual({ date: '2026-10-25', minutes: 120 });
  });
}

describe('in the time zone of the test run', () => {
  checkDstDays();
});

// Le navigateur d'un membre peut être réglé sur un autre fuseau : l'affichage reste en heure de Paris.
describe.each([
  // Montréal suit l'heure de l'Est (America/Toronto) : UTC-5 l'hiver
  ['Montréal', 'America/Toronto', 300],
  ['Tokyo', 'Asia/Tokyo', -540],
])('in a browser set to %s', (_, timeZone, januaryOffset) => {
  const previous = process.env['TZ'];
  beforeAll(() => {
    process.env['TZ'] = timeZone;
  });
  afterAll(() => {
    if (previous === undefined) delete process.env['TZ'];
    else process.env['TZ'] = previous;
  });

  it('really runs in that time zone', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(januaryOffset);
  });

  checkDstDays();

  it('shows a booking of the member at its Paris time and day', () => {
    // 9h00 – 10h00 à Paris le 3 novembre : 3h00 à Montréal, 17h00 à Tokyo
    const startsAt = new Date('2026-11-03T08:00:00.000Z');
    const endsAt = new Date('2026-11-03T09:00:00.000Z');
    expect(parisDateTime(startsAt)).toEqual({ date: '2026-11-03', minutes: 540 });
    expect(parisDateTime(endsAt)).toEqual({ date: '2026-11-03', minutes: 600 });
    expect(spanOn({ startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() }, '2026-11-03')).toEqual({
      from: 540,
      to: 600,
    });
  });

  it('keeps the Paris day late in the evening and early in the morning', () => {
    // 19h30 à Paris : déjà le lendemain à Tokyo ; 8h00 à Paris : encore la veille à Montréal
    expect(todayInParis(new Date('2026-11-03T18:30:00.000Z'))).toBe('2026-11-03');
    expect(todayInParis(new Date('2026-11-03T07:00:00.000Z'))).toBe('2026-11-03');
    expect(parisInstant('2026-11-03', 8 * 60).toISOString()).toBe('2026-11-03T07:00:00.000Z');
  });
});
