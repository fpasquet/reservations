import { describe, expect, it } from 'vitest';
import type { WaitlistEntry } from './types';
import { isOfferOpen, visibleEntries } from './waitlist';

const now = new Date('2026-11-03T09:00:00Z');

function entry(id: number, startsAt: string, overrides: Partial<WaitlistEntry> = {}): WaitlistEntry {
  return {
    id,
    room: { id: 1, name: 'La Serre' },
    member: { id: 1, fullName: 'Camille Martin' },
    title: `Inscription ${id}`,
    attendees: null,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
    createdAt: '2026-10-30T10:00:00Z',
    status: 'waiting',
    offerExpiresAt: null,
    bookingId: null,
    ...overrides,
  };
}

const offered = (expiresAt: string) => ({ status: 'offered' as const, offerExpiresAt: expiresAt });

describe('isOfferOpen', () => {
  it('is open until the end of the delay', () => {
    expect(isOfferOpen(entry(1, '2026-11-03T13:00:00Z', offered('2026-11-03T09:20:00Z')), now)).toBe(true);
    expect(isOfferOpen(entry(1, '2026-11-03T13:00:00Z', offered('2026-11-03T09:00:00Z')), now)).toBe(false);
    expect(isOfferOpen(entry(1, '2026-11-03T13:00:00Z'), now)).toBe(false);
  });
});

describe('visibleEntries', () => {
  it('shows offered slots first, then by start', () => {
    const entries = [
      entry(1, '2026-11-04T09:00:00Z'),
      entry(2, '2026-11-03T10:00:00Z'),
      entry(3, '2026-11-05T09:00:00Z', offered('2026-11-03T09:20:00Z')),
    ];
    expect(visibleEntries(entries, now).map((item) => item.id)).toEqual([3, 2, 1]);
  });

  it('drops entries whose slot has started and offers that have run out', () => {
    const entries = [
      entry(1, '2026-11-03T09:00:00Z'),
      entry(2, '2026-11-03T12:00:00Z', offered('2026-11-03T08:59:00Z')),
      entry(3, '2026-11-03T12:00:00Z'),
    ];
    expect(visibleEntries(entries, now).map((item) => item.id)).toEqual([3]);
  });
});
