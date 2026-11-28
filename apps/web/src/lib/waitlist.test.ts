import { describe, expect, it } from 'vitest';
import type { WaitlistEntry } from './types';
import { currentEntries, pendingOffers, positionLabel, timeLeftLabel } from './waitlist';

const entry = (overrides: Partial<WaitlistEntry>): WaitlistEntry => ({
  id: 1,
  room: { id: 1, name: 'La Serre' },
  member: { id: 2, fullName: 'Yanis Benali' },
  title: 'Atelier client',
  attendees: null,
  startsAt: '2026-11-03T09:00:00.000Z',
  endsAt: '2026-11-03T10:00:00.000Z',
  createdAt: '2026-11-02T08:00:00.000Z',
  status: 'waiting',
  offerExpiresAt: null,
  position: 1,
  ...overrides,
});

const now = new Date('2026-11-02T08:30:00Z');

describe('pendingOffers', () => {
  it('keeps the running offers, the most urgent first', () => {
    const later = entry({ id: 1, status: 'offered', offerExpiresAt: '2026-11-02T08:55:00.000Z' });
    const sooner = entry({ id: 2, status: 'offered', offerExpiresAt: '2026-11-02T08:40:00.000Z' });
    const expired = entry({ id: 3, status: 'offered', offerExpiresAt: '2026-11-02T08:30:00.000Z' });
    const waiting = entry({ id: 4 });
    expect(pendingOffers([later, sooner, expired, waiting], now).map((offer) => offer.id)).toEqual([2, 1]);
  });
});

describe('currentEntries', () => {
  it('drops the entries whose slot has started, and sorts the others by start', () => {
    const tomorrow = entry({ id: 1, startsAt: '2026-11-03T09:00:00.000Z' });
    const soon = entry({ id: 2, startsAt: '2026-11-02T10:00:00.000Z' });
    const started = entry({ id: 3, startsAt: '2026-11-02T08:30:00.000Z' });
    expect(currentEntries([tomorrow, soon, started], now).map((item) => item.id)).toEqual([2, 1]);
  });
});

describe('timeLeftLabel', () => {
  it('rounds the time left up to the minute', () => {
    expect(timeLeftLabel(entry({ offerExpiresAt: '2026-11-02T08:42:10.000Z' }), now)).toBe('13 min');
    expect(timeLeftLabel(entry({ offerExpiresAt: '2026-11-02T08:20:00.000Z' }), now)).toBe('0 min');
    expect(timeLeftLabel(entry({}), now)).toBe('');
  });
});

describe('positionLabel', () => {
  it('writes the rank in French', () => {
    expect(positionLabel(1)).toBe('1re');
    expect(positionLabel(3)).toBe('3e');
  });
});
