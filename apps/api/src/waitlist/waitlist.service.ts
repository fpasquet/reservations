import { Inject, Injectable } from '@nestjs/common';
import type { Booking, BookingRequest } from '../bookings/booking.js';
import { checkCapacity, checkSlot } from '../bookings/booking-rules.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from '../bookings/bookings.repository.js';
import { MEMBERS_REPOSITORY, type MembersRepository } from '../members/members.repository.js';
import { ROOMS_REPOSITORY, type RoomsRepository } from '../rooms/rooms.repository.js';
import { CLOCK, type Clock } from '../shared/clock.js';
import { DomainError } from '../shared/domain-error.js';
import type { WaitlistEntry } from './waitlist-entry.js';
import {
  checkConfirmation,
  checkWithdrawal,
  entriesToOffer,
  isExpiredOffer,
  isLiveOffer,
  offerExpiry,
  sameRoomOverlap,
} from './waitlist-rules.js';
import { WAITLIST_REPOSITORY, type WaitlistRepository } from './waitlist.repository.js';

interface RoomSlot {
  room: { id: number };
  startsAt: string;
  endsAt: string;
}

const toRoomSlot = (request: BookingRequest): RoomSlot => ({
  room: { id: request.roomId },
  startsAt: request.startsAt.toISOString(),
  endsAt: request.endsAt.toISOString(),
});

/**
 * Liste d'attente. Sans tâche planifiée, elle avance à chaque passage dans l'API (refresh) : les propositions
 * expirées se closent et les créneaux libérés sont proposés aux suivants.
 */
@Injectable()
export class WaitlistService {
  constructor(
    @Inject(WAITLIST_REPOSITORY) private readonly waitlist: WaitlistRepository,
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    @Inject(ROOMS_REPOSITORY) private readonly rooms: RoomsRepository,
    @Inject(MEMBERS_REPOSITORY) private readonly members: MembersRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Clôt les propositions dont le délai est écoulé, puis propose les créneaux libres aux premiers inscrits. */
  async refresh(now: Date = this.clock.now()): Promise<void> {
    const open = await this.waitlist.listOpen(now);
    const remaining: WaitlistEntry[] = [];
    for (const entry of open) {
      if (isExpiredOffer(entry, now)) {
        await this.waitlist.close(entry.id, 'expired', new Date(entry.offerExpiresAt ?? now));
      } else {
        remaining.push(entry);
      }
    }
    if (!remaining.some((entry) => entry.status === 'waiting')) return;

    const from = new Date(Math.min(...remaining.map((entry) => Date.parse(entry.startsAt))));
    const to = new Date(Math.max(...remaining.map((entry) => Date.parse(entry.endsAt))));
    const active = (await this.bookings.listBetween(from, to)).filter((booking) => booking.cancelledAt === null);
    for (const entry of entriesToOffer(remaining, active, now)) {
      await this.waitlist.offer(entry.id, now, offerExpiry(now));
    }
  }

  /** Le créneau, libre de toute réservation, est retenu pour un membre de la liste d'attente. */
  async isOnHold(request: BookingRequest, now: Date): Promise<boolean> {
    const slot = toRoomSlot(request);
    const open = await this.waitlist.listOpen(now);
    return open.some((entry) => isLiveOffer(entry, now) && sameRoomOverlap(entry, slot));
  }

  /** Inscrit le membre sur un créneau pris par une réservation ou retenu pour un autre inscrit. */
  async join(memberId: number, request: BookingRequest): Promise<WaitlistEntry> {
    const member = await this.members.get(memberId);
    if (!member) throw new DomainError('MEMBER_NOT_FOUND', `member ${memberId} not found`);
    const room = await this.rooms.get(request.roomId);
    if (!room) throw new DomainError('ROOM_NOT_FOUND', `room ${request.roomId} not found`, 'roomId');

    const now = this.clock.now();
    checkSlot(request, now);
    checkCapacity(room, request.attendees);
    await this.refresh(now);

    const slot = toRoomSlot(request);
    const open = await this.waitlist.listOpen(now);
    if (open.some((entry) => entry.member.id === memberId && sameRoomOverlap(entry, slot))) {
      throw new DomainError('ALREADY_ON_WAITLIST', 'the member is already on the waitlist for that slot');
    }
    const booked = (await this.bookings.listBetween(request.startsAt, request.endsAt, room.id)).some(
      (booking) => booking.cancelledAt === null && sameRoomOverlap(booking, slot),
    );
    const held = open.some((entry) => isLiveOffer(entry, now) && sameRoomOverlap(entry, slot));
    if (!booked && !held) {
      throw new DomainError('SLOT_AVAILABLE', `${room.name} is free at that time: book it instead`, 'startsAt');
    }

    return this.waitlist.create({ ...request, memberId });
  }

  /** Les inscriptions ouvertes du membre ; une inscription disparaît quand son créneau a commencé. */
  async memberEntries(memberId: number): Promise<WaitlistEntry[]> {
    const now = this.clock.now();
    await this.refresh(now);
    return this.waitlist.listOpenByMember(memberId, now);
  }

  /** Le membre prend le créneau qui lui est proposé : la réservation est créée. */
  async confirm(memberId: number, entryId: number): Promise<Booking> {
    const now = this.clock.now();
    await this.refresh(now);
    const entry = await this.mustGet(entryId);
    checkConfirmation(entry, memberId, now);

    const request: BookingRequest = {
      roomId: entry.room.id,
      title: entry.title,
      attendees: entry.attendees,
      startsAt: new Date(entry.startsAt),
      endsAt: new Date(entry.endsAt),
    };
    // Garde-fou : la proposition retient la salle, aucune réservation ne devrait l'avoir prise entre-temps.
    const booked = (await this.bookings.listBetween(request.startsAt, request.endsAt, entry.room.id)).some(
      (booking) => booking.cancelledAt === null && sameRoomOverlap(booking, entry),
    );
    if (booked) {
      throw new DomainError('ROOM_ALREADY_BOOKED', `${entry.room.name} is already booked at that time`, 'startsAt');
    }

    const booking = await this.bookings.create({ ...request, memberId });
    await this.waitlist.close(entry.id, 'confirmed', now, booking.id);
    return booking;
  }

  /** Le membre quitte la liste d'attente ; si le créneau lui était proposé, il passe au suivant. */
  async withdraw(memberId: number, entryId: number): Promise<WaitlistEntry> {
    const now = this.clock.now();
    const entry = await this.mustGet(entryId);
    checkWithdrawal(entry, memberId);
    const closed = await this.waitlist.close(entry.id, 'withdrawn', now);
    await this.refresh(now);
    return closed;
  }

  private async mustGet(id: number): Promise<WaitlistEntry> {
    const entry = await this.waitlist.get(id);
    if (!entry) throw new DomainError('WAITLIST_ENTRY_NOT_FOUND', `waitlist entry ${id} not found`);
    return entry;
  }
}
