import { randomUUID } from 'node:crypto';
import { test as base } from '@playwright/test';
import pg from 'pg';

// L'heure de l'interface et de l'API pendant les tests (docker-compose.yml, service e2e) : les dates des tests en
// découlent, quelle que soit l'heure réelle.
const fakeNow = process.env['FAKE_NOW'] ?? '';
if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?[+-]\d{2}:\d{2}$/.test(fakeNow)) {
  throw new Error(`FAKE_NOW must be an ISO 8601 date-time with a Paris offset, got "${fakeNow}"`);
}

/** Le décalage de Paris à FAKE_NOW (« +01:00 ») ; FAKE_NOW est choisi loin d'un changement d'heure. */
const parisOffset = fakeNow.slice(-6);

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** Aujourd'hui et demain, à Paris, selon FAKE_NOW. */
export const today = fakeNow.slice(0, 10);
export const tomorrow = addDays(today, 1);

/** L'instant de cette date à cette heure de Paris (« 10:00 »). */
export const parisInstant = (date: string, time: string) => `${date}T${time}:00${parisOffset}`;

export interface Room {
  id: number;
  name: string;
}

export interface Member {
  id: number;
  fullName: string;
}

/** Les données d'un test, à son nom : rien de partagé, les tests tournent en parallèle sur la même base. */
export interface TestData {
  room(): Promise<Room>;
  member(firstName: string): Promise<Member>;
  booking(booking: { room: Room; member: Member; title: string; startsAt: string; endsAt: string }): Promise<void>;
}

export const test = base.extend<{ data: TestData }, { db: pg.Pool }>({
  db: [
    // eslint-disable-next-line no-empty-pattern -- Playwright lit les fixtures dans la déstructuration.
    async ({}, use) => {
      const pool = new pg.Pool({ connectionString: process.env['DATABASE_URL'] });
      await use(pool);
      await pool.end();
    },
    { scope: 'worker' },
  ],

  data: async ({ db }, use) => {
    const suffix = randomUUID().slice(0, 8);
    await use({
      async room() {
        const name = `Salle ${suffix}`;
        const { rows } = await db.query<{ id: number }>(
          `insert into room (name, floor, capacity, equipment, color) values ($1, 0, 6, '{}', '#5b8a72') returning id`,
          [name],
        );
        return { id: rows[0]!.id, name };
      },
      async member(firstName) {
        const fullName = `${firstName} ${suffix}`;
        const { rows } = await db.query<{ id: number }>(
          `insert into member (full_name, email, company) values ($1, $2, 'La Verrière') returning id`,
          [fullName, `${firstName.toLowerCase()}.${suffix}@example.com`],
        );
        return { id: rows[0]!.id, fullName };
      },
      async booking({ room, member, title, startsAt, endsAt }) {
        await db.query(
          'insert into booking (room_id, member_id, title, starts_at, ends_at) values ($1, $2, $3, $4, $5)',
          [room.id, member.id, title, startsAt, endsAt],
        );
      },
    });
  },
});

export { expect } from '@playwright/test';
