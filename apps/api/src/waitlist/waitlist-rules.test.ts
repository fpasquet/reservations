import { describe, expect, it } from 'vitest';
import { DomainError } from '../shared/domain-error.js';
import type { WaitlistEntry } from './waitlist-entry.js';
import { checkConfirmation, checkWithdrawal, entriesToOffer, isLiveOffer, offerExpiry } from './waitlist-rules.js';

// Novembre : Paris est à UTC+1.
const at = (time: string, date = '2026-11-03') => new Date(`${date}T${time}:00+01:00`);
const now = at('09:10', '2026-11-02');

let nextId = 1;
function entry(
  overrides: Partial<WaitlistEntry> & { from?: string; to?: string; roomId?: number } = {},
): WaitlistEntry {
  const { from = '10:00', to = '11:00', roomId = 1, ...rest } = overrides;
  return {
    id: nextId++,
    room: { id: roomId, name: 'La Serre' },
    member: { id: 2, fullName: 'Yanis Benali' },
    title: 'Entretien',
    attendees: null,
    startsAt: at(from).toISOString(),
    endsAt: at(to).toISOString(),
    createdAt: at('08:00', '2026-11-02').toISOString(),
    status: 'waiting',
    offerExpiresAt: null,
    bookingId: null,
    ...rest,
  };
}

const booking = (from: string, to: string, roomId = 1) => ({
  room: { id: roomId },
  startsAt: at(from).toISOString(),
  endsAt: at(to).toISOString(),
});

function errorOf(check: () => void): DomainError {
  try {
    check();
  } catch (error) {
    if (error instanceof DomainError) return error;
  }
  throw new Error('expected a DomainError');
}

describe('offerExpiry', () => {
  it('gives 30 minutes to confirm', () => {
    expect(offerExpiry(now).toISOString()).toBe('2026-11-02T08:40:00.000Z');
  });
});

describe('isLiveOffer', () => {
  it('holds the slot until the end of the delay', () => {
    const offered = entry({ status: 'offered', offerExpiresAt: offerExpiry(now).toISOString() });
    expect(isLiveOffer(offered, now)).toBe(true);
    expect(isLiveOffer(offered, offerExpiry(now))).toBe(false);
    expect(isLiveOffer(entry(), now)).toBe(false);
  });
});

describe('entriesToOffer', () => {
  it('offers a freed slot to the first member on the list only', () => {
    const first = entry();
    const second = entry({ member: { id: 1, fullName: 'Camille Martin' } });
    expect(entriesToOffer([first, second], [], now)).toEqual([first]);
  });

  it('offers nothing while the slot is still booked, even partly', () => {
    expect(entriesToOffer([entry()], [booking('10:45', '11:30')], now)).toEqual([]);
  });

  it('ignores bookings of other rooms and bookings that only touch the slot', () => {
    const waiting = entry();
    expect(entriesToOffer([waiting], [booking('10:00', '11:00', 3), booking('11:00', '12:00')], now)).toEqual([
      waiting,
    ]);
  });

  it('waits while the slot is held for another member', () => {
    const held = entry({ status: 'offered', offerExpiresAt: offerExpiry(now).toISOString() });
    expect(entriesToOffer([held, entry({ from: '10:30', to: '11:30' })], [], now)).toEqual([]);
  });

  it('lets a later entry through when its slot is free and the first one is still blocked', () => {
    const blocked = entry({ from: '14:00', to: '15:00' });
    const free = entry();
    expect(entriesToOffer([blocked, free], [booking('14:00', '15:00')], now)).toEqual([free]);
  });

  it('skips slots that have started', () => {
    expect(entriesToOffer([entry()], [], at('10:00'))).toEqual([]);
  });
});

describe('checkConfirmation', () => {
  const offered = entry({ status: 'offered', offerExpiresAt: offerExpiry(now).toISOString() });

  it('lets the member confirm during the delay', () => {
    expect(() => checkConfirmation(offered, 2, now)).not.toThrow();
  });

  it('refuses another member', () => {
    expect(errorOf(() => checkConfirmation(offered, 1, now)).code).toBe('NOT_YOUR_WAITLIST_ENTRY');
  });

  it('refuses once the delay is over, or before any offer', () => {
    expect(errorOf(() => checkConfirmation(offered, 2, offerExpiry(now))).code).toBe('NO_PENDING_OFFER');
    expect(errorOf(() => checkConfirmation(entry(), 2, now)).code).toBe('NO_PENDING_OFFER');
  });
});

describe('checkWithdrawal', () => {
  it('lets the member leave an open entry', () => {
    expect(() => checkWithdrawal(entry(), 2)).not.toThrow();
  });

  it('refuses another member or a closed entry', () => {
    expect(errorOf(() => checkWithdrawal(entry(), 1)).code).toBe('NOT_YOUR_WAITLIST_ENTRY');
    expect(errorOf(() => checkWithdrawal(entry({ status: 'expired' }), 2)).code).toBe('WAITLIST_ENTRY_CLOSED');
  });
});
