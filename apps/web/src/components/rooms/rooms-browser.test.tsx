// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Room } from '@/lib/types';
import { RoomsBrowser } from './rooms-browser';

const room = (id: number, name: string, capacity: number): Room => ({
  id,
  name,
  floor: 0,
  capacity,
  equipment: [],
  color: '#336699',
  description: '',
});

const ROOMS = [room(1, 'Cabine 1', 2), room(2, 'La Serre', 8), room(3, 'Atelier', 14), room(4, 'Salon Étoilé', 20)];

// L'API filtre la capacité, comme le serveur ; le nom, lui, se filtre dans l'interface.
vi.mock('@/lib/api', () => ({
  getRooms: vi.fn(({ capacity }: { capacity?: number } = {}) =>
    Promise.resolve(ROOMS.filter((item) => capacity === undefined || item.capacity >= capacity)),
  ),
}));

const shownRooms = () => screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

async function renderBrowser() {
  const user = userEvent.setup();
  render(<RoomsBrowser />);
  await screen.findByText('4 salles');
  return user;
}

describe('RoomsBrowser', () => {
  afterEach(cleanup);

  it('filters the rooms by name, ignoring case', async () => {
    const user = await renderBrowser();
    await user.type(screen.getByLabelText('Nom'), 'SERRE');
    expect(shownRooms()).toEqual(['La Serre']);
    expect(screen.getByText('1 salle')).toBeTruthy();
  });

  it('ignores accents in the name', async () => {
    const user = await renderBrowser();
    await user.type(screen.getByLabelText('Nom'), 'etoile');
    expect(shownRooms()).toEqual(['Salon Étoilé']);
  });

  it('combines the name with the capacity', async () => {
    const user = await renderBrowser();
    await user.type(screen.getByLabelText('Nom'), 'er');
    expect(shownRooms()).toEqual(['La Serre', 'Atelier']);

    await user.selectOptions(screen.getByLabelText('Capacité'), '10');
    await screen.findByText('1 salle');
    // « La Serre » a le nom mais 8 places ; « Salon Étoilé » a les places mais pas le nom.
    expect(shownRooms()).toEqual(['Atelier']);
  });

  it('shows the empty state and clears every filter', async () => {
    const user = await renderBrowser();
    await user.selectOptions(screen.getByLabelText('Capacité'), '4');
    await screen.findByText('3 salles');
    await user.type(screen.getByLabelText('Nom'), 'piscine');

    expect(screen.getByText('Aucune salle ne correspond')).toBeTruthy();
    expect(screen.getByText('0 salle')).toBeTruthy();

    await user.click(screen.getAllByRole('button', { name: 'Effacer les filtres' })[0]!);
    await screen.findByText('4 salles');
    expect(screen.getByLabelText<HTMLInputElement>('Nom').value).toBe('');
    expect(screen.getByLabelText<HTMLSelectElement>('Capacité').value).toBe('');
  });
});
