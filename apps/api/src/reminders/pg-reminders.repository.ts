import { Inject, Injectable } from '@nestjs/common';
import type pg from 'pg';
import { DATABASE } from '../database.js';
import type { RemindersRepository } from './reminders.repository.js';

@Injectable()
export class PgRemindersRepository implements RemindersRepository {
  constructor(@Inject(DATABASE) private readonly db: pg.Pool) {}

  async claim(memberId: number, date: string, at: Date): Promise<boolean> {
    // La clé primaire tranche entre deux instances de l'API : une seule insère la ligne.
    const { rowCount } = await this.db.query(
      `insert into reminder_email (member_id, booking_date, sent_at) values ($1, $2, $3)
       on conflict do nothing`,
      [memberId, date, at],
    );
    return rowCount === 1;
  }

  async release(memberId: number, date: string): Promise<void> {
    await this.db.query('delete from reminder_email where member_id = $1 and booking_date = $2', [memberId, date]);
  }
}
