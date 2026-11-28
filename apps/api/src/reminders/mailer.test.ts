import { describe, expect, it } from 'vitest';
import { smtpConfigFromEnv } from './mailer.js';

describe('smtpConfigFromEnv', () => {
  it('disables emails without SMTP_HOST', () => {
    expect(smtpConfigFromEnv({})).toBeNull();
    expect(smtpConfigFromEnv({ SMTP_HOST: ' ' })).toBeNull();
  });

  it('reads the SMTP server, its credentials and the sender', () => {
    expect(
      smtpConfigFromEnv({
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_USER: 'robot',
        SMTP_PASSWORD: 'secret',
        MAIL_FROM: 'La Verrière <no-reply@example.com>',
      }),
    ).toEqual({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'robot',
      password: 'secret',
      from: 'La Verrière <no-reply@example.com>',
    });
  });

  it('defaults to port 587, no TLS from the start and no authentication', () => {
    expect(smtpConfigFromEnv({ SMTP_HOST: 'mailpit', SMTP_PORT: '' })).toMatchObject({
      port: 587,
      secure: false,
      user: null,
      password: null,
    });
  });

  it('refuses an invalid port', () => {
    expect(() => smtpConfigFromEnv({ SMTP_HOST: 'mailpit', SMTP_PORT: 'abc' })).toThrow(/SMTP_PORT/);
  });
});
