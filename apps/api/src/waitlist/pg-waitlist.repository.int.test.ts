import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PgBookingsRepository } from '../bookings/pg-bookings.repository.js';
import { connect } from '../database.js';
import { parisInstant } from '../shared/paris-time.js';
import { clearTables, insertMember, insertRoom } from '../testing/test-database.js';
import type { NewWaitlistEntry } from './waitlist-entry.js';
import { PgWaitlistRepository } from './pg-waitlist.repository.js';

const db = connect();
const waitlist = new PgWaitlistRepository(db);
const bookings = new PgBookingsRepository(db);
const date = '2026-11-03';
const at = (minutes: number, day = date) => parisInstant(day, minutes);

let serre: number;
let camille: number;
let yanis: number;

const join = (entry: Partial<NewWaitlistEntry> & { from: number; to: number; day?: string }) =>
  waitlist.create({
    roomId: entry.roomId ?? serre,
    memberId: entry.memberId ?? camille,
    title: entry.title ?? 'Point d’équipe',
    attendees: entry.attendees ?? null,
    startsAt: at(entry.from, entry.day),
    endsAt: at(entry.to, entry.day),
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
  it('stores a waiting entry with the room and the member', async () => {
    const created = await join({ from: 9 * 60, to: 10 * 60, attendees: 3, title: 'Rétrospective' });
    expect(created).toMatchObject({
      id: 1,
      room: { id: serre, name: 'La Serre' },
      member: { id: camille, fullName: 'Camille Martin' },
      title: 'Rétrospective',
      attendees: 3,
      startsAt: '2026-11-03T08:00:00.000Z',
      endsAt: '2026-11-03T09:00:00.000Z',
      status: 'waiting',
      offerExpiresAt: null,
      bookingId: null,
    });
    expect(await waitlist.get(created.id)).toEqual(created);
    expect(await waitlist.get(42)).toBeNull();
  });
});

describe('PgWaitlistRepository.listOpen', () => {
  it('gives the open entries of slots to come, in the order of registration', async () => {
    const first = await join({ from: 14 * 60, to: 15 * 60 });
    const second = await join({ from: 9 * 60, to: 10 * 60, memberId: yanis });
    const closed = await join({ from: 11 * 60, to: 12 * 60 });
    await waitlist.close(closed.id, 'withdrawn', at(8 * 60));
    await join({ from: 9 * 60, to: 10 * 60, day: '2026-11-02' });

    const found = await waitlist.listOpen(at(8 * 60));
    expect(found.map((entry) => entry.id)).toEqual([first.id, second.id]);
  });
});

describe('PgWaitlistRepository.listOpenByMember', () => {
  it('gives the open entries of one member, by start', async () => {
    await join({ from: 14 * 60, to: 15 * 60, title: 'Plus tard' });
    await join({ from: 9 * 60, to: 10 * 60, title: 'Matin' });
    await join({ from: 9 * 60, to: 10 * 60, memberId: yanis, title: 'Yanis' });

    const found = await waitlist.listOpenByMember(camille, at(8 * 60));
    expect(found.map((entry) => entry.title)).toEqual(['Matin', 'Plus tard']);
    expect(await waitlist.listOpenByMember(camille, at(9 * 60))).toHaveLength(1);
  });
});

describe('PgWaitlistRepository.offer and close', () => {
  it('records the offer, then the booking made on confirmation', async () => {
    const entry = await join({ from: 9 * 60, to: 10 * 60 });
    const offered = await waitlist.offer(entry.id, new Date('2026-11-02T10:00:00Z'), new Date('2026-11-02T10:30:00Z'));
    expect(offered).toMatchObject({ status: 'offered', offerExpiresAt: '2026-11-02T10:30:00.000Z' });

    const booking = await bookings.create({
      roomId: serre,
      memberId: camille,
      title: entry.title,
      attendees: null,
      startsAt: at(9 * 60),
      endsAt: at(10 * 60),
    });
    const confirmed = await waitlist.close(entry.id, 'confirmed', new Date('2026-11-02T10:10:00Z'), booking.id);
    expect(confirmed).toMatchObject({ status: 'confirmed', bookingId: booking.id });
    expect(await waitlist.listOpen(at(0))).toEqual([]);
  });

  it('refuses an unknown status', async () => {
    const entry = await join({ from: 9 * 60, to: 10 * 60 });
    await expect(db.query(`update waitlist_entry set status = 'lost' where id = $1`, [entry.id])).rejects.toThrow();
  });
});
