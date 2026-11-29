import type { EmailMessage, Mailer } from '../reminders/mailer.js';

/** Garde les e-mails au lieu de les envoyer ; `failFor` simule un serveur SMTP qui refuse une adresse. */
export class InMemoryMailer implements Mailer {
  readonly sent: EmailMessage[] = [];
  readonly failFor = new Set<string>();

  send(message: EmailMessage): Promise<void> {
    if (this.failFor.has(message.to.address)) return Promise.reject(new Error(`rejected ${message.to.address}`));
    this.sent.push(message);
    return Promise.resolve();
  }
}
