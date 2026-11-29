import nodemailer, { type Transporter } from 'nodemailer';

export const MAILER = Symbol('MAILER');

export interface EmailMessage {
  to: { name: string; address: string };
  subject: string;
  text: string;
  html: string;
}

/** L'envoi des e-mails, remplaçable dans les tests. */
export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  /** TLS dès la connexion (port 465) ; sinon STARTTLS si le serveur le propose. */
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

/** La configuration SMTP lue dans l'environnement (`SMTP_*`), ou null sans `SMTP_HOST` : pas d'envoi d'e-mails. */
export function smtpConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  const host = env['SMTP_HOST']?.trim();
  if (!host) return null;
  const port = Number(env['SMTP_PORT'] || 587);
  if (!Number.isInteger(port) || port <= 0)
    throw new Error(`SMTP_PORT must be a port number, got "${env['SMTP_PORT']}"`);
  return {
    host,
    port,
    secure: env['SMTP_SECURE'] === 'true',
    user: env['SMTP_USER'] || undefined,
    password: env['SMTP_PASSWORD'] || undefined,
    from: env['SMTP_FROM'] || 'La Verrière <reservations@la-verriere.local>',
  };
}

/** L'envoi des e-mails par un serveur SMTP (Mailpit en développement). */
export class SmtpMailer implements Mailer {
  private readonly transport: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user ? { user: config.user, pass: config.password } : undefined,
    });
  }

  /** Envoie le message au destinataire, avec l'expéditeur de la configuration (`SMTP_FROM`). */
  async send(message: EmailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.config.from, ...message });
  }
}
