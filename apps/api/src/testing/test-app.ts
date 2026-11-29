import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { BookingsController } from '../bookings/bookings.controller.js';
import { BOOKINGS_REPOSITORY } from '../bookings/bookings.repository.js';
import { BookingsService } from '../bookings/bookings.service.js';
import { ClosedDaysController } from '../closed-days/closed-days.controller.js';
import { ClosedDaysService } from '../closed-days/closed-days.service.js';
import { HOLIDAYS_FETCHER, type HolidaysFetcher, PublicHolidays } from '../closed-days/public-holidays.js';
import type { Member } from '../members/member.js';
import { MembersController } from '../members/members.controller.js';
import { MEMBERS_REPOSITORY } from '../members/members.repository.js';
import type { Room } from '../rooms/room.js';
import { RoomsController } from '../rooms/rooms.controller.js';
import { ROOMS_REPOSITORY } from '../rooms/rooms.repository.js';
import { CLOCK, type Clock } from '../shared/clock.js';
import { DomainErrorFilter } from '../shared/domain-error.filter.js';
import {
  InMemoryBookingsRepository,
  InMemoryMembersRepository,
  InMemoryRoomsRepository,
} from './in-memory-repositories.js';

export const rooms: Room[] = [
  {
    id: 1,
    name: 'La Serre',
    floor: 1,
    capacity: 8,
    equipment: ['screen', 'whiteboard'],
    color: '#5b8a72',
    description: '',
  },
  { id: 2, name: 'Cabine 1', floor: 0, capacity: 2, equipment: ['videoconference'], color: '#c0703f', description: '' },
  {
    id: 3,
    name: 'Atelier',
    floor: 0,
    capacity: 14,
    equipment: ['screen', 'videoconference', 'whiteboard', 'step_free_access'],
    color: '#3f6fb0',
    description: '',
  },
];

export const members: Member[] = [
  { id: 1, fullName: 'Camille Martin', email: 'camille@studio-ondes.fr', company: 'Studio Ondes' },
  { id: 2, fullName: 'Yanis Benali', email: 'yanis@benali.dev', company: 'Indépendant' },
];

export interface TestApp {
  app: INestApplication;
  http: ReturnType<typeof request>;
  clock: { current: Date };
  bookings: InMemoryBookingsRepository;
  /** Ce que renvoie l'API des jours fériés : une liste, ou une erreur si elle ne répond pas. */
  holidays: { current: Record<string, string> | Error; fetches: number };
}

/** Les jours fériés de l'API publique, ceux de la fin 2026 suffisent aux tests. */
export const publicHolidays: Record<string, string> = {
  '2026-11-01': 'Toussaint',
  '2026-11-11': 'Armistice',
  '2026-12-25': 'Jour de Noël',
};

/** L'API sur des dépôts en mémoire, à l'heure fixée par `clock.current`. */
export async function createTestApp(now: Date): Promise<TestApp> {
  const clock = { current: now };
  const fixedClock: Clock = { now: () => clock.current };
  const bookings = new InMemoryBookingsRepository(rooms, members, () => clock.current);
  const holidays: TestApp['holidays'] = { current: publicHolidays, fetches: 0 };
  const fetchHolidays: HolidaysFetcher = () => {
    holidays.fetches += 1;
    return holidays.current instanceof Error ? Promise.reject(holidays.current) : Promise.resolve(holidays.current);
  };
  const module = await Test.createTestingModule({
    controllers: [RoomsController, MembersController, BookingsController, ClosedDaysController],
    providers: [
      BookingsService,
      ClosedDaysService,
      PublicHolidays,
      { provide: HOLIDAYS_FETCHER, useValue: fetchHolidays },
      { provide: CLOCK, useValue: fixedClock },
      { provide: ROOMS_REPOSITORY, useValue: new InMemoryRoomsRepository(rooms) },
      { provide: MEMBERS_REPOSITORY, useValue: new InMemoryMembersRepository(members) },
      { provide: BOOKINGS_REPOSITORY, useValue: bookings },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.useGlobalFilters(new DomainErrorFilter());
  await app.init();
  return { app, http: request(app.getHttpServer() as Parameters<typeof request>[0]), clock, bookings, holidays };
}
