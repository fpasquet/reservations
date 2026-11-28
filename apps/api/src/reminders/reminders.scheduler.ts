import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { MAILER, type Mailer } from './mailer.js';
import { RemindersService } from './reminders.service.js';

const INTERVAL_MS = 60_000;

/** Vérifie chaque minute s'il y a des rappels à envoyer ; l'horloge (FAKE_NOW) décide de l'heure. */
@Injectable()
export class RemindersScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RemindersScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<unknown> | null = null;

  constructor(
    @Inject(RemindersService) private readonly reminders: RemindersService,
    @Inject(MAILER) private readonly mailer: Mailer | null,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.mailer) {
      this.logger.warn('SMTP_HOST is not set: reminder emails are disabled (see .env.example).');
      return;
    }
    this.tick();
    this.timer = setInterval(() => this.tick(), INTERVAL_MS);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  private tick(): void {
    // Un envoi lent ne se chevauche pas avec le suivant.
    if (this.running) return;
    this.running = this.reminders
      .sendDueReminders()
      .catch((error: unknown) => this.logger.error(`Reminders failed: ${String(error)}`))
      .finally(() => {
        this.running = null;
      });
  }
}
