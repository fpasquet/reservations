import { Body, Controller, Delete, Get, Headers, Inject, Param, Post, Query } from '@nestjs/common';
import type { Booking } from '../bookings/booking.js';
import { parseBookingRequest, parseMemberHeader } from '../bookings/booking-request.js';
import { parseId } from '../rooms/room.js';
import { DomainError } from '../shared/domain-error.js';
import type { WaitlistEntry } from './waitlist-entry.js';
import { WaitlistService } from './waitlist.service.js';

function entryId(id: string): number {
  const parsed = parseId(id);
  if (parsed === null) throw new DomainError('WAITLIST_ENTRY_NOT_FOUND', `waitlist entry ${id} not found`);
  return parsed;
}

@Controller('waitlist')
export class WaitlistController {
  constructor(@Inject(WaitlistService) private readonly waitlist: WaitlistService) {}

  /** `?memberId=` : les inscriptions ouvertes d'un membre, dont le créneau n'a pas commencé. */
  @Get()
  list(@Query('memberId') memberId: string | undefined): Promise<WaitlistEntry[]> {
    if (memberId === undefined) throw new DomainError('MISSING_FILTER', 'memberId is required');
    const id = parseId(memberId);
    if (id === null) throw new DomainError('INVALID_FIELD', 'memberId must be a positive integer', 'memberId');
    return this.waitlist.memberEntries(id);
  }

  /** Inscription sur un créneau déjà pris ; même corps que POST /bookings. */
  @Post()
  join(@Headers('x-member-id') memberId: string | undefined, @Body() body: unknown): Promise<WaitlistEntry> {
    return this.waitlist.join(parseMemberHeader(memberId), parseBookingRequest(body));
  }

  /** Confirme le créneau proposé : renvoie la réservation créée. */
  @Post(':id/confirm')
  confirm(@Headers('x-member-id') memberId: string | undefined, @Param('id') id: string): Promise<Booking> {
    return this.waitlist.confirm(parseMemberHeader(memberId), entryId(id));
  }

  /** Retire l'inscription. */
  @Delete(':id')
  withdraw(@Headers('x-member-id') memberId: string | undefined, @Param('id') id: string): Promise<WaitlistEntry> {
    return this.waitlist.withdraw(parseMemberHeader(memberId), entryId(id));
  }
}
