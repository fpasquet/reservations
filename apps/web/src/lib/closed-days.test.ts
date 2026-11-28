import { describe, expect, it } from 'vitest';
import { closureLabel } from './closed-days';

describe('closureLabel', () => {
  it('names the closure of the day', () => {
    expect(closureLabel([{ date: '2026-12-25', reason: 'Jour de Noël' }], '2026-12-25')).toBe('Fermé · Jour de Noël');
  });

  it('is null on an open day', () => {
    expect(closureLabel([], '2026-12-24')).toBeNull();
    expect(closureLabel([{ date: '2026-12-25', reason: 'Jour de Noël' }], '2026-12-24')).toBeNull();
  });
});
