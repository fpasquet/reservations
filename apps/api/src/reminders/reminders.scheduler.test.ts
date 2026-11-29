import { Logger } from '@nestjs/common';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clock } from '../shared/clock.js';
import { InMemoryMailer } from '../testing/in-memory-mailer.js';
import { RemindersScheduler } from './reminders.scheduler.js';
import type { RemindersService } from './reminders.service.js';

describe('RemindersScheduler', () => {
  beforeAll(() => Logger.overrideLogger(false));
  const clock: Clock = { now: () => new Date() };
  let sendReminders: ReturnType<typeof vi.fn<(date: string) => Promise<number>>>;
  let scheduler: RemindersScheduler;

  const start = (mailer: InMemoryMailer | null = new InMemoryMailer()) => {
    scheduler = new RemindersScheduler({ sendReminders } as unknown as RemindersService, clock, mailer);
    scheduler.onApplicationBootstrap();
  };

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-11-02T09:00:00+01:00') });
    sendReminders = vi.fn<(date: string) => Promise<number>>(() => Promise.resolve(0));
  });

  afterEach(() => {
    scheduler.onApplicationShutdown();
    vi.useRealTimers();
  });

  it('sends the reminders for the next day at 18h00 in Paris, then every day', async () => {
    start();

    await vi.advanceTimersByTimeAsync(9 * 3600_000 - 1);
    expect(sendReminders).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(sendReminders).toHaveBeenCalledExactlyOnceWith('2026-11-03');

    await vi.advanceTimersByTimeAsync(24 * 3600_000);
    expect(sendReminders).toHaveBeenCalledTimes(2);
    expect(sendReminders).toHaveBeenLastCalledWith('2026-11-04');
  });

  it('does not catch up when started after 18h00', async () => {
    vi.setSystemTime(new Date('2026-11-02T18:30:00+01:00'));
    start();

    await vi.advanceTimersByTimeAsync(23.5 * 3600_000 - 1);
    expect(sendReminders).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(sendReminders).toHaveBeenCalledExactlyOnceWith('2026-11-04');
  });

  it('keeps going after a failed run', async () => {
    sendReminders.mockRejectedValueOnce(new Error('database down'));
    start();

    await vi.advanceTimersByTimeAsync(33 * 3600_000);
    expect(sendReminders.mock.calls).toEqual([['2026-11-03'], ['2026-11-04']]);
  });

  it('stays idle without a mailer', async () => {
    start(null);

    await vi.advanceTimersByTimeAsync(48 * 3600_000);
    expect(sendReminders).not.toHaveBeenCalled();
  });
});
