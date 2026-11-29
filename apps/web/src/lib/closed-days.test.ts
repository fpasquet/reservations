import { describe, expect, it } from 'vitest';
import { closedDayLabel } from './closed-days';

describe('closedDayLabel', () => {
  it('names the public holiday after « Fermé · »', () => {
    expect(closedDayLabel({ date: '2026-11-11', reason: '11 novembre' })).toBe('Fermé · 11 novembre');
  });
});
