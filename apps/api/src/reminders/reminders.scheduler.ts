import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { CLOCK, type Clock } from '../shared/clock.js';
import { nextDate, parisDateTime } from '../shared/paris-time.js';
import { MAILER, type Mailer } from './mailer.js';
import { nextReminderAt } from './reminder-rules.js';
import { RemindersService } from './reminders.service.js';

/**
 * Envoie les rappels chaque jour à 18h00 (Paris) pour les réservations du lendemain, selon l'horloge de l'API.
 * Pas de rattrapage : une API arrêtée à 18h00 n'envoie pas les rappels de ce jour-là, plutôt que de risquer un doublon.
 */
@Injectable()
export class RemindersScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RemindersScheduler.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(RemindersService) private readonly reminders: RemindersService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Optional() @Inject(MAILER) private readonly mailer: Mailer | null,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.mailer) {
      this.logger.warn('SMTP_HOST is not set: booking reminders are disabled');
      return;
    }
    this.schedule(this.clock.now());
  }

  onApplicationShutdown(): void {
    clearTimeout(this.timer);
  }

  private schedule(after: Date): void {
    const at = nextReminderAt(after);
    this.timer = setTimeout(() => void this.run(at), Math.max(0, at.getTime() - this.clock.now().getTime()));
    this.timer.unref();
  }

  private async run(at: Date): Promise<void> {
    const date = nextDate(parisDateTime(at).date);
    try {
      const sent = await this.reminders.sendReminders(date);
      this.logger.log(`sent ${sent} booking reminder(s) for ${date}`);
    } catch (error) {
      this.logger.error(`booking reminders for ${date} failed: ${String(error)}`);
    }
    // Le minuteur peut se déclencher un peu tôt : le suivant part au plus tôt de l'envoi qui vient d'avoir lieu.
    const now = this.clock.now();
    this.schedule(now > at ? now : at);
  }
}
