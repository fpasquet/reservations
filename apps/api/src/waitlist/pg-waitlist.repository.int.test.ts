import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PgBookingsRepository } from '../bookings/pg-bookings.repository.js';
import { connect } from '../database.js';
import { parisInstant } from '../shared/paris-time.js';
import { clearTables, insertMember, insertRoom } from '../testing/test-database.js';
import { PgWaitlistRepository } from './pg-waitlist.repository.js';

const db = connect();
const waitlist = new PgWaitlistRepository(db);
const bookings = new PgBookingsRepository(db);
const at = (minutes: number, day = '2026-11-03') => parisInstant(day, minutes);

let serre: number;
let camille: number;
let yanis: number;

const join = (memberId: number, from = 10 * 60, to = 11 * 60) =>
  waitlist.create({
    roomId: serre,
    memberId,
    title: 'Atelier client',
    attendees: 3,
    startsAt: at(from),
    endsAt: at(to),
  });

beforeEach(async () => {
  await clearTables(db);
  serre = await insertRoom(db, { name: 'La Serre', capacity: 8 });
  camille = await insertMember(db, 'Camille Martin');
  yanis = await insertMember(db, 'Yanis Benali');
});

afterAll(async () => {
  await db.end();
});

describe('PgWaitlistRepository.create', () => {
  it('stores the entry and gives it back with the room and the member', async () => {
    const created = await join(yanis);
    expect(created).toMatchObject({
      id: 1,
      room: { id: serre, name: 'La Serre' },
      member: { id: yanis, fullName: 'Yanis Benali' },
      title: 'Atelier client',
      attendees: 3,
      startsAt: '2026-11-03T09:00:00.000Z',
      endsAt: '2026-11-03T10:00:00.000Z',
      offeredAt: null,
      expiredAt: null,
      withdrawnAt: null,
      bookingId: null,
    });
    expect(await waitlist.get(created.id)).toEqual(created);
    expect(await waitlist.get(42)).toBeNull();
  });
});

describe('PgWaitlistRepository.listOpen', () => {
  it('gives the open entries in the order of sign-up', async () => {
    const first = await join(yanis);
    const second = await join(camille);
    expect((await waitlist.listOpen(at(8 * 60))).map((entry) => entry.id)).toEqual([first.id, second.id]);
  });

  it('leaves out confirmed, withdrawn and expired entries', async () => {
    const confirmed = await join(yanis);
    const withdrawn = await join(camille);
    const expired = await join(yanis, 14 * 60, 15 * 60);
    const open = await join(camille, 16 * 60, 17 * 60);
    const booking = await bookings.create({
      roomId: serre,
      memberId: yanis,
      title: 'Atelier client',
      attendees: null,
      startsAt: at(10 * 60),
      endsAt: at(11 * 60),
    });
    await waitlist.markConfirmed(confirmed.id, booking.id);
    expect((await waitlist.markWithdrawn(withdrawn.id, at(8 * 60))).withdrawnAt).toBe('2026-11-03T07:00:00.000Z');
    await waitlist.markOffered(expired.id, at(8 * 60));
    await waitlist.markExpired(expired.id, at(8 * 60 + 30));

    expect((await waitlist.listOpen(at(8 * 60))).map((entry) => entry.id)).toEqual([open.id]);
    expect(await waitlist.get(expired.id)).toMatchObject({
      offeredAt: '2026-11-03T07:00:00.000Z',
      expiredAt: '2026-11-03T07:30:00.000Z',
    });
    expect((await waitlist.get(confirmed.id))?.bookingId).toBe(booking.id);
  });

  it('leaves out a waiting entry whose slot has started, but keeps a running offer', async () => {
    const waiting = await join(yanis);
    const offered = await join(camille);
    await waitlist.markOffered(offered.id, at(9 * 60 + 45));
    expect((await waitlist.listOpen(at(10 * 60))).map((entry) => entry.id)).toEqual([offered.id]);
    expect(waiting.id).not.toBe(offered.id);
  });
});
