import { Logger } from '@nestjs/common';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InMemoryMailer } from '../testing/in-memory-mailer.js';
import { InMemoryBookingsRepository, InMemoryMembersRepository } from '../testing/in-memory-repositories.js';
import { members, rooms } from '../testing/test-app.js';
import { RemindersService } from './reminders.service.js';

const at = (date: string, time: string) => new Date(`${date}T${time}:00+01:00`);

describe('RemindersService', () => {
  beforeAll(() => Logger.overrideLogger(false));
  let bookings: InMemoryBookingsRepository;
  let mailer: InMemoryMailer;
  let service: RemindersService;

  const book = (memberId: number, roomId: number, start: string, end: string, date = '2026-11-03') =>
    bookings.create({
      memberId,
      roomId,
      title: `Réunion ${start}`,
      attendees: null,
      startsAt: at(date, start),
      endsAt: at(date, end),
    });

  beforeEach(() => {
    bookings = new InMemoryBookingsRepository(rooms, members, () => at('2026-11-01', '10:00'));
    mailer = new InMemoryMailer();
    service = new RemindersService(bookings, new InMemoryMembersRepository(members), mailer, 'http://localhost:3030');
  });

  it('sends one email per member, with all their bookings of the day', async () => {
    await book(1, 1, '09:00', '10:00');
    await book(1, 3, '14:00', '15:00');
    await book(2, 2, '11:00', '12:00');
    await book(2, 2, '11:00', '12:00', '2026-11-04');

    expect(await service.sendReminders('2026-11-03')).toBe(2);

    expect(mailer.sent.map((email) => email.to.address)).toEqual(['camille@studio-ondes.fr', 'yanis@benali.dev']);
    expect(mailer.sent[0]?.text).toContain('9h00 – 10h00 · La Serre');
    expect(mailer.sent[0]?.text).toContain('14h00 – 15h00 · Atelier');
    expect(mailer.sent[1]?.text.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(1);
  });

  it('sends nothing for a cancelled booking', async () => {
    const cancelled = await book(1, 1, '09:00', '10:00');
    await bookings.cancel(cancelled.id, at('2026-11-02', '08:00'));
    await book(2, 2, '11:00', '12:00');

    expect(await service.sendReminders('2026-11-03')).toBe(1);
    expect(mailer.sent.map((email) => email.to.address)).toEqual(['yanis@benali.dev']);
  });

  it('sends nothing on a day without bookings', async () => {
    expect(await service.sendReminders('2026-11-03')).toBe(0);
    expect(mailer.sent).toEqual([]);
  });

  it('still reminds the other members when one email fails', async () => {
    await book(1, 1, '09:00', '10:00');
    await book(2, 2, '11:00', '12:00');
    mailer.failFor.add('camille@studio-ondes.fr');

    expect(await service.sendReminders('2026-11-03')).toBe(1);
    expect(mailer.sent.map((email) => email.to.address)).toEqual(['yanis@benali.dev']);
  });
});
