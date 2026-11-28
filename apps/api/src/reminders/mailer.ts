import { createTransport } from 'nodemailer';

export const MAILER = Symbol('MAILER');

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string | null;
  password: string | null;
  from: string;
}

/** La configuration SMTP des variables d'environnement (.env.example), ou null sans SMTP_HOST : pas d'envoi. */
export function smtpConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  const host = env['SMTP_HOST']?.trim();
  if (!host) return null;
  const port = Number(env['SMTP_PORT'] || 587);
  if (!Number.isInteger(port) || port <= 0)
    throw new Error(`SMTP_PORT must be a port number, got "${env['SMTP_PORT']}"`);
  return {
    host,
    port,
    secure: env['SMTP_SECURE']?.trim() === 'true',
    user: env['SMTP_USER']?.trim() || null,
    password: env['SMTP_PASSWORD'] || null,
    from: env['MAIL_FROM']?.trim() || 'La Verrière <reservations@la-verriere.fr>',
  };
}

export class SmtpMailer implements Mailer {
  private readonly transport;

  constructor(private readonly config: SmtpConfig) {
    this.transport = createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user ? { user: config.user, pass: config.password ?? '' } : undefined,
    });
  }

  async send(email: Email): Promise<void> {
    await this.transport.sendMail({ from: this.config.from, ...email });
  }
}

/** Le transport SMTP configuré, ou null si l'envoi d'e-mails n'est pas configuré. */
export function mailerFromEnv(env: NodeJS.ProcessEnv = process.env): Mailer | null {
  const config = smtpConfigFromEnv(env);
  return config ? new SmtpMailer(config) : null;
}
