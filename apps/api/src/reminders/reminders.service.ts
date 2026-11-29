import { Inject, Injectable, Logger } from '@nestjs/common';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from '../bookings/bookings.repository.js';
import { MEMBERS_REPOSITORY, type MembersRepository } from '../members/members.repository.js';
import { parisDayRange } from '../shared/paris-time.js';
import { MAILER, type Mailer } from './mailer.js';
import { reminderEmail } from './reminder-email.js';
import { remindersByMember } from './reminder-rules.js';

/** L'adresse publique de l'interface web (`APP_URL`), base des liens des e-mails. */
export const APP_URL = Symbol('APP_URL');

/** Les rappels par e-mail des réservations d'une journée, un e-mail par membre. */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    @Inject(MEMBERS_REPOSITORY) private readonly members: MembersRepository,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(APP_URL) private readonly appUrl: string,
  ) {}

  /** Envoie à chaque membre un seul e-mail avec ses réservations de cette journée de Paris ; renvoie le nombre d'envois. */
  async sendReminders(date: string): Promise<number> {
    const { from, to } = parisDayRange(date);
    const byMember = remindersByMember(await this.bookings.listBetween(from, to), date);
    if (byMember.size === 0) return 0;
    const members = new Map((await this.members.list()).map((member) => [member.id, member]));

    let sent = 0;
    for (const [memberId, bookings] of byMember) {
      const member = members.get(memberId);
      if (!member) continue;
      // Un envoi qui échoue ne prive pas les autres membres de leur rappel.
      try {
        await this.mailer.send(reminderEmail(member, date, bookings, this.appUrl));
        sent += 1;
      } catch (error) {
        this.logger.error(`reminder for member ${memberId} on ${date} failed: ${String(error)}`);
      }
    }
    return sent;
  }
}
