import { Inject, Injectable } from '@nestjs/common';
import type { Booking, BookingRequest } from '../bookings/booking.js';
import { checkCapacity, checkSlot, overlaps } from '../bookings/booking-rules.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from '../bookings/bookings.repository.js';
import { MEMBERS_REPOSITORY, type MembersRepository } from '../members/members.repository.js';
import { ROOMS_REPOSITORY, type RoomsRepository } from '../rooms/rooms.repository.js';
import { CLOCK, type Clock } from '../shared/clock.js';
import { DomainError } from '../shared/domain-error.js';
import type { WaitlistEntry, WaitlistEntryView } from './waitlist-entry.js';
import { isLiveOffer, memberEntries, settleQueue } from './waitlist-rules.js';
import { WAITLIST_REPOSITORY, type WaitlistRepository } from './waitlist.repository.js';

const slotOf = (slot: { startsAt: string; endsAt: string }) => ({
  startsAt: new Date(slot.startsAt),
  endsAt: new Date(slot.endsAt),
});

@Injectable()
export class WaitlistService {
  constructor(
    @Inject(WAITLIST_REPOSITORY) private readonly waitlist: WaitlistRepository,
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    @Inject(ROOMS_REPOSITORY) private readonly rooms: RoomsRepository,
    @Inject(MEMBERS_REPOSITORY) private readonly members: MembersRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Fait avancer la liste d'attente jusqu'à `now` (offres échues, créneaux libérés) et rend les inscriptions ouvertes. */
  async settle(now: Date = this.clock.now()): Promise<WaitlistEntry[]> {
    const open = await this.waitlist.listOpen(now);
    if (open.length === 0) return open;
    const changes = settleQueue(open, await this.bookingsAround(open), now);
    for (const change of changes) {
      if (change.kind === 'offer') await this.waitlist.markOffered(change.entryId, change.at);
      else await this.waitlist.markExpired(change.entryId, change.at);
    }
    return changes.length === 0 ? open : this.waitlist.listOpen(now);
  }

  /** Les inscriptions en cours d'un membre, par heure de début. */
  async memberEntries(memberId: number): Promise<WaitlistEntryView[]> {
    const now = this.clock.now();
    return memberEntries(await this.settle(now), memberId, now);
  }

  /** Le créneau est proposé à un autre membre, qui a encore le temps de le confirmer. */
  async isHeldForAnother(memberId: number, request: BookingRequest): Promise<boolean> {
    const now = this.clock.now();
    const open = await this.settle(now);
    return open.some(
      (entry) =>
        entry.member.id !== memberId &&
        entry.room.id === request.roomId &&
        isLiveOffer(entry, now) &&
        overlaps(request, slotOf(entry)),
    );
  }

  /** Inscrit le membre sur la liste d'attente d'un créneau déjà pris. */
  async join(memberId: number, request: BookingRequest): Promise<WaitlistEntryView> {
    const member = await this.members.get(memberId);
    if (!member) throw new DomainError('MEMBER_NOT_FOUND', `member ${memberId} not found`);
    const room = await this.rooms.get(request.roomId);
    if (!room) throw new DomainError('ROOM_NOT_FOUND', `room ${request.roomId} not found`, 'roomId');

    const now = this.clock.now();
    checkSlot(request, now);
    checkCapacity(room, request.attendees);

    const open = await this.settle(now);
    const sameRoom = (await this.bookings.listBetween(request.startsAt, request.endsAt, room.id)).filter(
      (booking) => booking.cancelledAt === null && overlaps(request, slotOf(booking)),
    );
    if (sameRoom.some((booking) => booking.member.id === memberId)) {
      throw new DomainError('OWN_BOOKING_ON_SLOT', 'you already have a booking at that time', 'startsAt');
    }
    const overlapping = open.filter((entry) => entry.room.id === room.id && overlaps(request, slotOf(entry)));
    if (overlapping.some((entry) => entry.member.id === memberId)) {
      throw new DomainError('ALREADY_WAITLISTED', 'you are already on the waiting list for that time', 'startsAt');
    }
    const held = overlapping.some((entry) => isLiveOffer(entry, now));
    if (sameRoom.length === 0 && !held) {
      throw new DomainError('SLOT_AVAILABLE', `${room.name} is free at that time: book it instead`, 'startsAt');
    }

    const created = await this.waitlist.create({ ...request, memberId });
    const view = memberEntries(await this.settle(now), memberId, now).find((entry) => entry.id === created.id);
    if (!view) throw new Error(`waitlist entry ${created.id} vanished`);
    return view;
  }

  /** Le membre confirme le créneau qui lui est proposé : il devient sa réservation. */
  async confirm(memberId: number, entryId: number): Promise<Booking> {
    const now = this.clock.now();
    const entry = await this.ownEntry(memberId, entryId, await this.settle(now));
    if (!entry || !isLiveOffer(entry, now)) {
      throw new DomainError('NO_PENDING_OFFER', 'no offer is waiting for a confirmation on this entry');
    }
    const booking = await this.bookings.create({
      roomId: entry.room.id,
      memberId,
      title: entry.title,
      attendees: entry.attendees,
      ...slotOf(entry),
    });
    await this.waitlist.markConfirmed(entry.id, booking.id);
    return booking;
  }

  /** Le membre quitte la liste d'attente ; s'il avait une offre, le créneau passe au suivant. */
  async withdraw(memberId: number, entryId: number): Promise<void> {
    const now = this.clock.now();
    const entry = await this.ownEntry(memberId, entryId, await this.settle(now));
    if (!entry || new Date(entry.startsAt) <= now) {
      throw new DomainError('WAITLIST_ENTRY_CLOSED', 'this waiting list entry is no longer open');
    }
    await this.waitlist.markWithdrawn(entry.id, now);
    if (isLiveOffer(entry, now)) await this.settle(now);
  }

  /** L'inscription ouverte du membre, ou null si elle est close ; refuse celle d'un autre membre. */
  private async ownEntry(memberId: number, entryId: number, open: WaitlistEntry[]): Promise<WaitlistEntry | null> {
    const entry = await this.waitlist.get(entryId);
    if (!entry) throw new DomainError('WAITLIST_ENTRY_NOT_FOUND', `waiting list entry ${entryId} not found`);
    if (entry.member.id !== memberId) {
      throw new DomainError('NOT_YOUR_WAITLIST_ENTRY', 'only the member who signed up can do this');
    }
    return open.find((candidate) => candidate.id === entryId) ?? null;
  }

  /** Les réservations qui recouvrent les créneaux attendus, salle par salle. */
  private async bookingsAround(entries: WaitlistEntry[]): Promise<Booking[]> {
    const byRoom = new Map<number, { from: Date; to: Date }>();
    for (const entry of entries) {
      const { startsAt, endsAt } = slotOf(entry);
      const range = byRoom.get(entry.room.id);
      byRoom.set(entry.room.id, {
        from: range && range.from < startsAt ? range.from : startsAt,
        to: range && range.to > endsAt ? range.to : endsAt,
      });
    }
    const lists = await Promise.all(
      [...byRoom].map(([roomId, { from, to }]) => this.bookings.listBetween(from, to, roomId)),
    );
    return lists.flat();
  }
}
