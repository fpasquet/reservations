import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { members, rooms } from '../testing/test-app.js';
import {
  InMemoryBookingsRepository,
  InMemoryMembersRepository,
  InMemoryRemindersRepository,
} from '../testing/in-memory-repositories.js';
import type { Email, Mailer } from './mailer.js';
import { RemindersService } from './reminders.service.js';

// Novembre : Paris est à UTC+1.
const at = (date: string, time: string) => new Date(`${date}T${time}:00+01:00`);
const today = '2026-11-02';
const tomorrow = '2026-11-03';

class RecordingMailer implements Mailer {
  readonly sent: Email[] = [];
  failFor: string | null = null;

  send(email: Email): Promise<void> {
    if (email.to === this.failFor) return Promise.reject(new Error('SMTP down'));
    this.sent.push(email);
    return Promise.resolve();
  }
}

Logger.overrideLogger(false);

describe('RemindersService', () => {
  let clock: { current: Date };
  let bookings: InMemoryBookingsRepository;
  let reminders: InMemoryRemindersRepository;
  let mailer: RecordingMailer;
  let service: RemindersService;

  const book = (memberId: number, date: string, start: string, end: string, title = 'Point hebdo', roomId = 1) =>
    bookings.create({ memberId, roomId, title, attendees: null, startsAt: at(date, start), endsAt: at(date, end) });

  beforeEach(() => {
    clock = { current: at(today, '18:00') };
    bookings = new InMemoryBookingsRepository(rooms, members, () => clock.current);
    reminders = new InMemoryRemindersRepository();
    mailer = new RecordingMailer();
    service = new RemindersService(
      bookings,
      new InMemoryMembersRepository(members),
      reminders,
      mailer,
      { now: () => clock.current },
      'http://localhost:3030',
    );
  });

  it('sends nothing before 18:00 in Paris', async () => {
    await book(1, tomorrow, '10:00', '11:00');
    clock.current = at(today, '17:59');
    expect(await service.sendDueReminders()).toBe(0);
    expect(mailer.sent).toEqual([]);
  });

  it('sends one email per member at 18:00 with all the bookings of the next day', async () => {
    await book(1, tomorrow, '14:00', '15:00', 'Revue design', 3);
    await book(1, tomorrow, '09:00', '10:00', 'Point hebdo', 1);
    await book(2, tomorrow, '10:00', '11:00', 'Entretien', 2);
    await book(1, '2026-11-04', '10:00', '11:00', 'Après-demain');
    await book(1, today, '19:00', '20:00', "Aujourd'hui");

    expect(await service.sendDueReminders()).toBe(2);
    const camille = mailer.sent.find((email) => email.to === 'camille@studio-ondes.fr');
    expect(camille?.text).toContain('Vous avez 2 réservations demain, mardi 3 novembre');
    expect(camille?.text.indexOf('Point hebdo')).toBeLessThan(camille?.text.indexOf('Revue design') ?? 0);
    expect(camille?.text).not.toContain('Après-demain');
    expect(camille?.text).not.toContain("Aujourd'hui");
    expect(mailer.sent.find((email) => email.to === 'yanis@benali.dev')?.text).toContain('Entretien');
  });

  it('sends the reminder of a day only once', async () => {
    await book(1, tomorrow, '10:00', '11:00');
    await service.sendDueReminders();
    clock.current = at(today, '18:01');
    await book(1, tomorrow, '15:00', '16:00');
    expect(await service.sendDueReminders()).toBe(0);
    expect(mailer.sent).toHaveLength(1);
  });

  it('catches up later in the evening if 18:00 was missed', async () => {
    await book(1, tomorrow, '10:00', '11:00');
    clock.current = at(today, '22:30');
    expect(await service.sendDueReminders()).toBe(1);
  });

  it('leaves out cancelled bookings, and members with only cancelled bookings', async () => {
    const kept = await book(1, tomorrow, '10:00', '11:00', 'Gardée');
    const cancelled = await book(1, tomorrow, '14:00', '15:00', 'Annulée');
    const onlyOne = await book(2, tomorrow, '10:00', '11:00', 'Entretien', 2);
    await bookings.cancel(cancelled.id, at(today, '12:00'));
    await bookings.cancel(onlyOne.id, at(today, '12:00'));

    expect(await service.sendDueReminders()).toBe(1);
    expect(mailer.sent[0]?.to).toBe('camille@studio-ondes.fr');
    expect(mailer.sent[0]?.text).toContain('Vous avez une réservation demain');
    expect(mailer.sent[0]?.text).toContain(kept.title);
    expect(mailer.sent[0]?.text).not.toContain('Annulée');
  });

  it('retries a reminder whose email failed', async () => {
    await book(1, tomorrow, '10:00', '11:00');
    mailer.failFor = 'camille@studio-ondes.fr';
    expect(await service.sendDueReminders()).toBe(0);
    mailer.failFor = null;
    expect(await service.sendDueReminders()).toBe(1);
  });
});
