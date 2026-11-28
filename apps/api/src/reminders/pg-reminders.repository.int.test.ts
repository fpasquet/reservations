import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { connect } from '../database.js';
import { clearTables, insertMember } from '../testing/test-database.js';
import { PgRemindersRepository } from './pg-reminders.repository.js';

const db = connect();
const reminders = new PgRemindersRepository(db);
const now = new Date('2026-11-02T17:00:00Z');

beforeEach(async () => {
  await clearTables(db);
  await insertMember(db, 'Camille Martin');
});

afterAll(async () => {
  await db.end();
});

describe('PgRemindersRepository', () => {
  it('claims the reminder of a member and a day only once', async () => {
    expect(await reminders.claim(1, '2026-11-03', now)).toBe(true);
    expect(await reminders.claim(1, '2026-11-03', now)).toBe(false);
    expect(await reminders.claim(1, '2026-11-04', now)).toBe(true);
  });

  it('lets a released reminder be claimed again', async () => {
    await reminders.claim(1, '2026-11-03', now);
    await reminders.release(1, '2026-11-03');
    expect(await reminders.claim(1, '2026-11-03', now)).toBe(true);
  });
});
