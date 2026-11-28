import { describe, expect, it } from 'vitest';
import type { Booking } from '../bookings/booking.js';
import type { WaitlistEntry } from './waitlist-entry.js';
import { isLiveOffer, memberEntries, offerExpiresAt, settleQueue } from './waitlist-rules.js';

// Novembre : Paris est à UTC+1.
const at = (time: string, date = '2026-11-03') => `${date}T${time}:00+01:00`;
const iso = (time: string, date?: string) => new Date(at(time, date)).toISOString();
const date = (time: string, date?: string) => new Date(at(time, date));

let nextId = 1;

function entry(overrides: Partial<WaitlistEntry> & { memberId?: number; roomId?: number } = {}): WaitlistEntry {
  const { memberId = 2, roomId = 1, ...rest } = overrides;
  return {
    id: nextId++,
    room: { id: roomId, name: `Salle ${roomId}` },
    member: { id: memberId, fullName: `Membre ${memberId}` },
    title: 'Point hebdo',
    attendees: null,
    startsAt: iso('10:00'),
    endsAt: iso('11:00'),
    createdAt: iso('08:00', '2026-11-02'),
    offeredAt: null,
    expiredAt: null,
    withdrawnAt: null,
    bookingId: null,
    ...rest,
  };
}

function booking(overrides: Partial<Booking> & { roomId?: number } = {}): Booking {
  const { roomId = 1, ...rest } = overrides;
  return {
    id: 1,
    room: { id: roomId, name: `Salle ${roomId}` },
    member: { id: 1, fullName: 'Membre 1' },
    title: 'Réunion',
    attendees: null,
    startsAt: iso('10:00'),
    endsAt: iso('11:00'),
    createdAt: iso('08:00', '2026-11-01'),
    cancelledAt: null,
    ...rest,
  };
}

describe('offerExpiresAt', () => {
  it('gives 30 minutes after the slot was freed', () => {
    expect(offerExpiresAt(entry({ offeredAt: iso('08:10') }))).toEqual(date('08:40'));
  });

  it('ends the offer when the slot starts', () => {
    expect(offerExpiresAt(entry({ offeredAt: iso('09:45') }))).toEqual(date('10:00'));
  });

  it('gives null while the member is still waiting', () => {
    expect(offerExpiresAt(entry())).toBeNull();
  });
});

describe('isLiveOffer', () => {
  it('holds until the end of the 30 minutes', () => {
    const offered = entry({ offeredAt: iso('08:10') });
    expect(isLiveOffer(offered, date('08:39'))).toBe(true);
    expect(isLiveOffer(offered, date('08:40'))).toBe(false);
    expect(isLiveOffer(entry(), date('08:39'))).toBe(false);
  });
});

describe('settleQueue', () => {
  it('leaves the queue alone while the slot is taken', () => {
    expect(settleQueue([entry()], [booking()], date('08:00'))).toEqual([]);
  });

  it('offers a freed slot to the first member who signed up', () => {
    const first = entry({ memberId: 2 });
    const second = entry({ memberId: 3 });
    const cancelled = booking({ cancelledAt: iso('08:05') });
    expect(settleQueue([first, second], [cancelled], date('08:05'))).toEqual([
      { kind: 'offer', entryId: first.id, at: date('08:05') },
    ]);
  });

  it('passes the slot to the next member when the offer expires, at its expiry', () => {
    const first = entry({ memberId: 2, offeredAt: iso('08:05') });
    const second = entry({ memberId: 3 });
    const cancelled = booking({ cancelledAt: iso('08:05') });
    expect(settleQueue([first, second], [cancelled], date('08:50'))).toEqual([
      { kind: 'expire', entryId: first.id, at: date('08:35') },
      { kind: 'offer', entryId: second.id, at: date('08:35') },
    ]);
  });

  it('runs through several expired offers in a row', () => {
    const first = entry({ memberId: 2, offeredAt: iso('08:05') });
    const second = entry({ memberId: 3 });
    const third = entry({ memberId: 4 });
    expect(settleQueue([first, second, third], [], date('09:20'))).toEqual([
      { kind: 'expire', entryId: first.id, at: date('08:35') },
      { kind: 'offer', entryId: second.id, at: date('08:35') },
      { kind: 'expire', entryId: second.id, at: date('09:05') },
      { kind: 'offer', entryId: third.id, at: date('09:05') },
    ]);
  });

  it('does not offer the slot to the next member while an offer is still running', () => {
    const first = entry({ memberId: 2, offeredAt: iso('08:05') });
    const second = entry({ memberId: 3, startsAt: iso('10:30'), endsAt: iso('11:30') });
    expect(settleQueue([first, second], [], date('08:20'))).toEqual([]);
  });

  it('keeps a slot still partly taken by another booking', () => {
    const waiting = entry({ startsAt: iso('10:00'), endsAt: iso('12:00') });
    const bookings = [
      booking({ cancelledAt: iso('08:05') }),
      booking({ startsAt: iso('11:00'), endsAt: iso('12:00') }),
    ];
    expect(settleQueue([waiting], bookings, date('08:05'))).toEqual([]);
  });

  it('ignores bookings of other rooms and slots that do not overlap', () => {
    const waiting = entry();
    const bookings = [booking({ roomId: 2 }), booking({ startsAt: iso('11:00'), endsAt: iso('12:00') })];
    expect(settleQueue([waiting], bookings, date('08:05'))).toHaveLength(1);
  });

  it('expires an offer at the start of the slot and offers nothing more', () => {
    const first = entry({ memberId: 2, offeredAt: iso('09:45') });
    const second = entry({ memberId: 3 });
    expect(settleQueue([first, second], [], date('10:05'))).toEqual([
      { kind: 'expire', entryId: first.id, at: date('10:00') },
    ]);
  });

  it('serves members waiting on separate slots of the same room independently', () => {
    const morning = entry({ memberId: 2 });
    const afternoon = entry({ memberId: 3, startsAt: iso('14:00'), endsAt: iso('15:00') });
    expect(settleQueue([morning, afternoon], [], date('08:05')).map((change) => change.entryId)).toEqual([
      morning.id,
      afternoon.id,
    ]);
  });
});

describe('memberEntries', () => {
  it('gives the entries of the member, with their status and their place in the queue', () => {
    const other = entry({ memberId: 3 });
    const mine = entry({ memberId: 2 });
    const offered = entry({ memberId: 2, startsAt: iso('14:00'), endsAt: iso('15:00'), offeredAt: iso('08:00') });

    expect(memberEntries([other, mine, offered], 2, date('08:10'))).toMatchObject([
      { id: mine.id, status: 'waiting', offerExpiresAt: null, position: 2 },
      { id: offered.id, status: 'offered', offerExpiresAt: iso('08:30'), position: 1 },
    ]);
  });

  it('leaves out an entry whose slot has started', () => {
    expect(memberEntries([entry({ memberId: 2 })], 2, date('10:00'))).toEqual([]);
  });

  it('leaves out an expired offer', () => {
    expect(
      memberEntries([entry({ memberId: 2, offeredAt: iso('08:00'), expiredAt: iso('08:30') })], 2, date('08:40')),
    ).toEqual([]);
  });
});
