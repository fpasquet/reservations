import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Booking } from '../bookings/booking.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from '../bookings/bookings.repository.js';
import { MEMBERS_REPOSITORY, type MembersRepository } from '../members/members.repository.js';
import { CLOCK, type Clock } from '../shared/clock.js';
import { nextDate, parisDateTime, parisDayRange } from '../shared/paris-time.js';
import { MAILER, type Mailer } from './mailer.js';
import { reminderEmail } from './reminder-email.js';
import { REMINDERS_REPOSITORY, type RemindersRepository } from './reminders.repository.js';

/** Heure de Paris, en minutes depuis minuit, à partir de laquelle partent les rappels du lendemain. */
export const REMINDER_TIME = 18 * 60;

export const APP_URL = Symbol('APP_URL');

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    @Inject(MEMBERS_REPOSITORY) private readonly members: MembersRepository,
    @Inject(REMINDERS_REPOSITORY) private readonly reminders: RemindersRepository,
    // Le planificateur ne démarre pas sans transport SMTP : ici, il est toujours là.
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_URL) private readonly appUrl: string,
  ) {}

  /**
   * Envoie les rappels du lendemain s'il est 18h00 passées à Paris ; ceux déjà envoyés ne repartent pas. Appelé
   * régulièrement : une API arrêtée à 18h00 rattrape les rappels à son redémarrage, dans la soirée.
   * Renvoie le nombre d'e-mails envoyés.
   */
  async sendDueReminders(): Promise<number> {
    const now = this.clock.now();
    const today = parisDateTime(now);
    if (today.minutes < REMINDER_TIME) return 0;
    const tomorrow = nextDate(today.date);

    const { from, to } = parisDayRange(tomorrow);
    const byMember = new Map<number, Booking[]>();
    for (const booking of await this.bookings.listBetween(from, to)) {
      if (booking.cancelledAt !== null || new Date(booking.startsAt) < from) continue;
      byMember.set(booking.member.id, [...(byMember.get(booking.member.id) ?? []), booking]);
    }

    let sent = 0;
    for (const [memberId, bookings] of byMember) {
      if (!(await this.reminders.claim(memberId, tomorrow, now))) continue;
      try {
        const member = await this.members.get(memberId);
        if (!member) throw new Error(`member ${memberId} not found`);
        await this.mailer.send(reminderEmail(member, tomorrow, bookings, this.appUrl));
        sent += 1;
      } catch (error) {
        await this.reminders.release(memberId, tomorrow);
        this.logger.error(`Reminder for member ${memberId} on ${tomorrow} not sent: ${String(error)}`);
      }
    }
    if (sent > 0) this.logger.log(`${sent} reminder(s) sent for ${tomorrow}`);
    return sent;
  }
}
