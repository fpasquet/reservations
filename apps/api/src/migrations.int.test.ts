import { afterAll, describe, expect, it } from 'vitest';
import { connect } from './database.js';
import { migrate } from './migrations.js';

const db = connect();

afterAll(async () => {
  await db.end();
});

describe('migrate', () => {
  it('applies nothing the second time', async () => {
    expect(await migrate(db)).toEqual([]);
  });

  it('records every migration file', async () => {
    const { rows } = await db.query<{ name: string }>('select name from schema_migration order by name');
    expect(rows.map((row) => row.name)).toEqual(['0001_rooms_members_bookings.sql', '0002_room_hourly_rate.sql']);
  });

  it('requires an hourly rate on every room', async () => {
    const { rows } = await db.query<{ is_nullable: string }>(
      `select is_nullable from information_schema.columns where table_name = 'room' and column_name = 'hourly_rate'`,
    );
    expect(rows).toEqual([{ is_nullable: 'NO' }]);
  });
});
