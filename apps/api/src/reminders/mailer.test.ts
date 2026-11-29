import { describe, expect, it } from 'vitest';
import { smtpConfigFromEnv } from './mailer.js';

describe('smtpConfigFromEnv', () => {
  it('is null without SMTP_HOST', () => {
    expect(smtpConfigFromEnv({})).toBeNull();
    expect(smtpConfigFromEnv({ SMTP_HOST: ' ' })).toBeNull();
  });

  it('reads the SMTP_* variables', () => {
    expect(
      smtpConfigFromEnv({
        SMTP_HOST: 'smtp.example.org',
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_USER: 'resa',
        SMTP_PASSWORD: 'secret',
        SMTP_FROM: 'La Verrière <resa@example.org>',
      }),
    ).toEqual({
      host: 'smtp.example.org',
      port: 465,
      secure: true,
      user: 'resa',
      password: 'secret',
      from: 'La Verrière <resa@example.org>',
    });
  });

  it('has defaults for port, TLS, credentials and sender', () => {
    expect(smtpConfigFromEnv({ SMTP_HOST: 'mailpit' })).toMatchObject({
      port: 587,
      secure: false,
      user: undefined,
      password: undefined,
    });
  });

  it('refuses an invalid port', () => {
    expect(() => smtpConfigFromEnv({ SMTP_HOST: 'mailpit', SMTP_PORT: 'abc' })).toThrow(/SMTP_PORT/);
  });
});
