import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import type { Booking } from '../bookings/booking.js';
import { parseBookingRequest, parseMemberHeader } from '../bookings/booking-request.js';
import { parseId } from '../rooms/room.js';
import { DomainError } from '../shared/domain-error.js';
import type { WaitlistEntryView } from './waitlist-entry.js';
import { WaitlistService } from './waitlist.service.js';

function entryId(value: string): number {
  const id = parseId(value);
  if (id === null) throw new DomainError('WAITLIST_ENTRY_NOT_FOUND', `waiting list entry ${value} not found`);
  return id;
}

@Controller('waitlist')
export class WaitlistController {
  constructor(@Inject(WaitlistService) private readonly waitlist: WaitlistService) {}

  /** `?memberId=` : les inscriptions en cours d'un membre (créneau à venir, en attente ou proposé). */
  @Get()
  list(@Query('memberId') memberId: string | undefined): Promise<WaitlistEntryView[]> {
    if (memberId === undefined) throw new DomainError('MISSING_FILTER', 'memberId is required');
    const id = parseId(memberId);
    if (id === null) throw new DomainError('INVALID_FIELD', 'memberId must be a positive integer', 'memberId');
    return this.waitlist.memberEntries(id);
  }

  /** Même corps qu'une réservation : `{ roomId, title, attendees?, startsAt, endsAt }`. */
  @Post()
  join(@Headers('x-member-id') memberId: string | undefined, @Body() body: unknown): Promise<WaitlistEntryView> {
    return this.waitlist.join(parseMemberHeader(memberId), parseBookingRequest(body));
  }

  /** Confirme le créneau proposé : rend la réservation créée. */
  @Post(':id/confirm')
  @HttpCode(201)
  confirm(@Headers('x-member-id') memberId: string | undefined, @Param('id') id: string): Promise<Booking> {
    return this.waitlist.confirm(parseMemberHeader(memberId), entryId(id));
  }

  @Delete(':id')
  @HttpCode(204)
  withdraw(@Headers('x-member-id') memberId: string | undefined, @Param('id') id: string): Promise<void> {
    return this.waitlist.withdraw(parseMemberHeader(memberId), entryId(id));
  }
}
