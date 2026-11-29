import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parisDateTime, parisInstant, todayInParis } from './paris-time';
import {
  agenda,
  firstBookableStart,
  freeSlots,
  gridColumns,
  prefillFor,
  slotStarts,
  spanOn,
  timeOptions,
} from './schedule';

const date = '2026-11-03';
const booking = (from: number, to: number, day = date) => ({
  startsAt: parisInstant(day, from).toISOString(),
  endsAt: parisInstant(day, to).toISOString(),
});

describe('slotStarts', () => {
  it('cuts the opening hours into 24 half hours', () => {
    const starts = slotStarts();
    expect(starts).toHaveLength(24);
    expect(starts[0]).toBe(480);
    expect(starts.at(-1)).toBe(1170);
  });
});

describe('timeOptions', () => {
  it('steps by a quarter hour, both ends included', () => {
    expect(timeOptions(480, 540)).toEqual([480, 495, 510, 525, 540]);
  });
});

describe('spanOn', () => {
  it('places a booking of the day', () => {
    expect(spanOn(booking(600, 690), date)).toEqual({ from: 600, to: 690 });
  });

  it('ignores a booking of another day', () => {
    expect(spanOn(booking(600, 690, '2026-11-04'), date)).toBeNull();
  });
});

describe('gridColumns', () => {
  it('turns a span into grid columns, one per quarter hour', () => {
    expect(gridColumns({ from: 480, to: 540 })).toEqual({ start: 1, end: 5 });
    expect(gridColumns({ from: 615, to: 1200 })).toEqual({ start: 10, end: 49 });
  });
});

describe('freeSlots', () => {
  it('leaves out the half hours a booking touches', () => {
    const free = freeSlots([{ from: 555, to: 600 }], null);
    expect(free).not.toContain(540);
    expect(free).not.toContain(570);
    expect(free).toContain(600);
    expect(free).toContain(510);
  });

  it('leaves out the half hours already over today', () => {
    const free = freeSlots([], 10 * 60 + 10);
    expect(free[0]).toBe(600);
  });
});

describe('prefillFor', () => {
  it('proposes one hour from the slot', () => {
    expect(prefillFor(600, [], null)).toEqual({ from: 600, to: 660 });
  });

  it('stops at the next booking', () => {
    expect(prefillFor(600, [{ from: 630, to: 700 }], null)).toEqual({ from: 600, to: 630 });
  });

  it('starts at the next quarter hour when the slot has begun', () => {
    expect(prefillFor(600, [], 607)).toEqual({ from: 615, to: 675 });
  });
});

describe('agenda', () => {
  it('fills the gaps between bookings with free time', () => {
    const items = agenda([
      { span: { from: 600, to: 660 }, booking: 'b' },
      { span: { from: 540, to: 600 }, booking: 'a' },
    ]);
    expect(items).toEqual([
      { kind: 'free', from: 480, to: 540 },
      { kind: 'booking', from: 540, to: 600, booking: 'a' },
      { kind: 'booking', from: 600, to: 660, booking: 'b' },
      { kind: 'free', from: 660, to: 1200 },
    ]);
  });

  it('is one free span on an empty day', () => {
    expect(agenda([])).toEqual([{ kind: 'free', from: 480, to: 1200 }]);
  });
});

describe('firstBookableStart', () => {
  const now = { date: '2026-11-03', minutes: 10 * 60 + 5 };

  it('starts at the next quarter hour today', () => {
    expect(firstBookableStart('2026-11-03', now)).toEqual({ date: '2026-11-03', from: 615 });
  });

  it('starts at 9h00 another day, and never in the past', () => {
    expect(firstBookableStart('2026-11-05', now)).toEqual({ date: '2026-11-05', from: 540 });
    expect(firstBookableStart('2026-11-01', now)).toEqual({ date: '2026-11-03', from: 615 });
  });

  it('moves to the next day after the last quarter hour', () => {
    expect(firstBookableStart('2026-11-03', { date: '2026-11-03', minutes: 19 * 60 + 50 })).toEqual({
      date: '2026-11-04',
      from: 540,
    });
  });
});

// Les dimanches de changement d'heure 2026 : 2h00 devient 3h00 le 29 mars, 3h00 redevient 2h00 le 25 octobre.
describe.each([
  { day: '2026-03-29', opening: '2026-03-29T06:00:00.000Z', closing: '2026-03-29T18:00:00.000Z' },
  { day: '2026-10-25', opening: '2026-10-25T07:00:00.000Z', closing: '2026-10-25T19:00:00.000Z' },
])('on $day, when the clocks change', ({ day, opening, closing }) => {
  it('opens at 8h00 and closes at 20h00, Paris time', () => {
    expect(parisInstant(day, 8 * 60).toISOString()).toBe(opening);
    expect(parisInstant(day, 20 * 60).toISOString()).toBe(closing);
  });

  it('places every half hour of the day where it was booked', () => {
    for (const from of slotStarts()) {
      expect(spanOn(booking(from, from + 30, day), day)).toEqual({ from, to: from + 30 });
    }
  });

  it('shows a whole-day booking from 8h00 to 20h00', () => {
    const span = spanOn({ startsAt: opening, endsAt: closing }, day);
    expect(span).toEqual({ from: 480, to: 1200 });
    expect(gridColumns(span!)).toEqual({ start: 1, end: 49 });
  });

  it('shows a booking received from the API at its Paris time', () => {
    // 10h00-11h30 à Paris, tel que l'API le renvoie (UTC+1 en mars avant 2h00, UTC+2 ensuite ; l'inverse en octobre).
    const offset = day === '2026-03-29' ? '+02:00' : '+01:00';
    const received = { startsAt: `${day}T10:00:00${offset}`, endsAt: `${day}T11:30:00${offset}` };
    expect(spanOn(received, day)).toEqual({ from: 600, to: 690 });
  });
});

// getTimezoneOffset : minutes à ajouter à l'heure locale pour obtenir UTC, en novembre.
describe.each([
  { timeZone: 'America/Montreal', utcOffset: 300 },
  { timeZone: 'Asia/Tokyo', utcOffset: -540 },
])('in a browser set to $timeZone', ({ timeZone, utcOffset }) => {
  const browserTimeZone = process.env.TZ;

  beforeAll(() => {
    process.env.TZ = timeZone;
  });

  afterAll(() => {
    if (browserTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = browserTimeZone;
  });

  it('really runs in that time zone', () => {
    expect(new Date('2026-11-03T12:00:00Z').getTimezoneOffset()).toBe(utcOffset);
  });

  it('shows the bookings of the day at their Paris time', () => {
    const received = { startsAt: '2026-11-03T09:00:00.000Z', endsAt: '2026-11-03T10:30:00.000Z' };
    expect(spanOn(received, date)).toEqual({ from: 600, to: 690 });
    expect(spanOn(received, '2026-11-04')).toBeNull();
    expect(spanOn(received, '2026-11-02')).toBeNull();
  });

  it('keeps a booking at the end of the Paris day on that day', () => {
    // 19h00-20h00 à Paris : le lendemain à Tokyo, toujours le 3 à Montréal mais à 13h00.
    const received = { startsAt: '2026-11-03T18:00:00.000Z', endsAt: '2026-11-03T19:00:00.000Z' };
    expect(spanOn(received, date)).toEqual({ from: 1140, to: 1200 });
  });

  it('sends the times picked in the planning as Paris times', () => {
    expect(parisInstant(date, 9 * 60).toISOString()).toBe('2026-11-03T08:00:00.000Z');
    expect(parisInstant('2026-03-29', 9 * 60).toISOString()).toBe('2026-03-29T07:00:00.000Z');
    expect(parisInstant('2026-10-25', 9 * 60).toISOString()).toBe('2026-10-25T08:00:00.000Z');
  });

  it('takes today from the Paris calendar', () => {
    // 0h30 à Paris le 3 : encore le 2 à Montréal, déjà 8h30 le 3 à Tokyo.
    expect(todayInParis(new Date('2026-11-02T23:30:00Z'))).toBe('2026-11-03');
    // 23h30 à Paris le 3 : déjà le 4 à Tokyo.
    expect(todayInParis(new Date('2026-11-03T22:30:00Z'))).toBe('2026-11-03');
    expect(parisDateTime(new Date('2026-11-03T22:30:00Z')).minutes).toBe(23 * 60 + 30);
  });

  it('places bookings at their Paris time on the days the clocks change', () => {
    expect(spanOn({ startsAt: '2026-03-29T06:00:00.000Z', endsAt: '2026-03-29T18:00:00.000Z' }, '2026-03-29')).toEqual({
      from: 480,
      to: 1200,
    });
    expect(spanOn({ startsAt: '2026-10-25T07:00:00.000Z', endsAt: '2026-10-25T19:00:00.000Z' }, '2026-10-25')).toEqual({
      from: 480,
      to: 1200,
    });
  });
});
