import { Inject, Injectable } from '@nestjs/common';
import type pg from 'pg';
import { DATABASE } from '../database.js';
import { DomainError } from '../shared/domain-error.js';
import type { Booking, NewBooking } from './booking.js';
import type { BookingsRepository } from './bookings.repository.js';

interface BookingRow {
  id: number;
  title: string;
  attendees: number | null;
  starts_at: Date;
  ends_at: Date;
  created_at: Date;
  cancelled_at: Date | null;
  room_id: number;
  room_name: string;
  member_id: number;
  member_name: string;
}

const SELECT = `
  select b.id, b.title, b.attendees, b.starts_at, b.ends_at, b.created_at, b.cancelled_at,
         r.id as room_id, r.name as room_name, m.id as member_id, m.full_name as member_name
  from booking b
  join room r on r.id = b.room_id
  join member m on m.id = b.member_id`;

// Contrainte d'exclusion de la migration 0002 : deux réservations non annulées d'une salle ne se chevauchent pas.
const NO_OVERLAP = 'booking_room_no_overlap';

const isOverlap = (error: unknown): boolean =>
  error instanceof Error &&
  'code' in error &&
  error.code === '23P01' &&
  'constraint' in error &&
  error.constraint === NO_OVERLAP;

const toBooking = (row: BookingRow): Booking => ({
  id: row.id,
  room: { id: row.room_id, name: row.room_name },
  member: { id: row.member_id, fullName: row.member_name },
  title: row.title,
  attendees: row.attendees,
  startsAt: row.starts_at.toISOString(),
  endsAt: row.ends_at.toISOString(),
  createdAt: row.created_at.toISOString(),
  cancelledAt: row.cancelled_at?.toISOString() ?? null,
});

@Injectable()
export class PgBookingsRepository implements BookingsRepository {
  constructor(@Inject(DATABASE) private readonly db: pg.Pool) {}

  async listBetween(from: Date, to: Date, roomId?: number): Promise<Booking[]> {
    const { rows } = await this.db.query<BookingRow>(
      `${SELECT}
       where b.starts_at < $2 and b.ends_at > $1 and ($3::integer is null or b.room_id = $3)
       order by b.starts_at, r.name`,
      [from, to, roomId ?? null],
    );
    return rows.map(toBooking);
  }

  async listByMember(memberId: number): Promise<Booking[]> {
    const { rows } = await this.db.query<BookingRow>(`${SELECT} where b.member_id = $1 order by b.starts_at`, [
      memberId,
    ]);
    return rows.map(toBooking);
  }

  async get(id: number): Promise<Booking | null> {
    const { rows } = await this.db.query<BookingRow>(`${SELECT} where b.id = $1`, [id]);
    return rows[0] ? toBooking(rows[0]) : null;
  }

  async create(booking: NewBooking): Promise<Booking> {
    try {
      const { rows } = await this.db.query<{ id: number }>(
        `insert into booking (room_id, member_id, title, attendees, starts_at, ends_at)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [booking.roomId, booking.memberId, booking.title, booking.attendees, booking.startsAt, booking.endsAt],
      );
      return await this.mustGet(rows[0]?.id);
    } catch (error) {
      // Le service vérifie déjà le créneau ; ce cas reste celui d'une demande concurrente arrivée entre-temps.
      if (isOverlap(error)) {
        throw new DomainError(
          'ROOM_ALREADY_BOOKED',
          `room ${booking.roomId} is already booked at that time`,
          'startsAt',
        );
      }
      throw error;
    }
  }

  async cancel(id: number, at: Date): Promise<Booking> {
    await this.db.query('update booking set cancelled_at = $2 where id = $1', [id, at]);
    return this.mustGet(id);
  }

  private async mustGet(id: number | undefined): Promise<Booking> {
    const booking = id === undefined ? null : await this.get(id);
    if (!booking) throw new Error(`booking ${id} vanished`);
    return booking;
  }
}
