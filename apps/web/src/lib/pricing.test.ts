import { describe, expect, it } from 'vitest';
import { bookingCost, formatPrice, hourlyRateLabel } from './pricing';

describe('formatPrice', () => {
  it('writes the amount in French, with non-breaking spaces', () => {
    expect(formatPrice(2500)).toBe('25,00\u00a0€');
    expect(formatPrice(850)).toBe('8,50\u00a0€');
    expect(formatPrice(0)).toBe('0,00\u00a0€');
    expect(formatPrice(123456)).toBe('1\u00a0234,56\u00a0€');
  });
});

describe('hourlyRateLabel', () => {
  it('shows the hourly rate before taxes', () => {
    expect(hourlyRateLabel(2500)).toBe('25,00\u00a0€ HT / h');
  });
});

describe('bookingCost', () => {
  it('multiplies the hourly rate by the duration, to the quarter of an hour', () => {
    expect(bookingCost(2500, 15)).toBe(625);
    expect(bookingCost(2500, 30)).toBe(1250);
    expect(bookingCost(2500, 60)).toBe(2500);
    expect(bookingCost(2500, 90)).toBe(3750);
    expect(bookingCost(800, 45)).toBe(600);
    expect(bookingCost(6000, 240)).toBe(24000);
  });

  it('costs nothing without a duration', () => {
    expect(bookingCost(4000, 0)).toBe(0);
  });
});
