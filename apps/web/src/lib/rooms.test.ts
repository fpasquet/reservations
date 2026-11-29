import { describe, expect, it } from 'vitest';
import { floorLabel, matchesName, seatsLabel } from './rooms';

describe('floorLabel', () => {
  it('names the floors in French', () => {
    expect(floorLabel(0)).toBe('Rez-de-chaussée');
    expect(floorLabel(1)).toBe('1er étage');
    expect(floorLabel(2)).toBe('2e étage');
  });
});

describe('seatsLabel', () => {
  it('agrees with the number of seats', () => {
    expect(seatsLabel(1)).toBe('1 place');
    expect(seatsLabel(14)).toBe('14 places');
  });
});

describe('matchesName', () => {
  it('finds a part of the name', () => {
    expect(matchesName('La Serre', 'serr')).toBe(true);
    expect(matchesName('La Serre', 'atelier')).toBe(false);
  });

  it('ignores case', () => {
    expect(matchesName('La Serre', 'SERRE')).toBe(true);
  });

  it('ignores accents in the name and in the query', () => {
    expect(matchesName('Salon Étoilé', 'etoile')).toBe(true);
    expect(matchesName('Atelier', 'atélier')).toBe(true);
  });

  it('keeps every room for an empty or blank query', () => {
    expect(matchesName('La Serre', '')).toBe(true);
    expect(matchesName('La Serre', '   ')).toBe(true);
  });

  it('ignores spaces around the query', () => {
    expect(matchesName('La Serre', '  serre ')).toBe(true);
  });
});
