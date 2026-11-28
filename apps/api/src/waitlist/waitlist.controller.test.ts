import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

// Novembre : Paris est à UTC+1.
const at = (date: string, time: string) => `${date}T${time}:00+01:00`;
const tuesday = '2026-11-03';
const slot = { roomId: 1, title: 'Point hebdo', startsAt: at(tuesday, '10:00'), endsAt: at(tuesday, '11:00') };

describe('waitlist', () => {
  let api: TestApp;

  const book = (memberId: string, overrides: Record<string, unknown> = {}) =>
    api.http
      .post('/bookings')
      .set('X-Member-Id', memberId)
      .send({ ...slot, ...overrides });
  const join = (memberId: string, overrides: Record<string, unknown> = {}) =>
    api.http
      .post('/waitlist')
      .set('X-Member-Id', memberId)
      .send({ ...slot, title: 'Atelier client', ...overrides });
  const cancel = (memberId: string, id: number) => api.http.delete(`/bookings/${id}`).set('X-Member-Id', memberId);
  const entriesOf = (memberId: string) => api.http.get(`/waitlist?memberId=${memberId}`);
  const confirm = (memberId: string, id: number) =>
    api.http.post(`/waitlist/${id}/confirm`).set('X-Member-Id', memberId);
  const withdraw = (memberId: string, id: number) => api.http.delete(`/waitlist/${id}`).set('X-Member-Id', memberId);
  const idOf = (response: { body: unknown }) => (response.body as { id: number }).id;

  beforeEach(async () => {
    api = await createTestApp(new Date(at('2026-11-02', '09:10')));
  });

  afterEach(async () => {
    await api.app.close();
  });

  describe('POST /waitlist', () => {
    it('signs the member up for a slot already booked', async () => {
      await book('1');
      const response = await join('2');
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        room: { id: 1, name: 'La Serre' },
        member: { id: 2, fullName: 'Yanis Benali' },
        title: 'Atelier client',
        startsAt: '2026-11-03T09:00:00.000Z',
        endsAt: '2026-11-03T10:00:00.000Z',
        status: 'waiting',
        offerExpiresAt: null,
        position: 1,
      });
    });

    it('refuses a free slot', async () => {
      const response = await join('2');
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'SLOT_AVAILABLE' });
    });

    it('refuses the member who booked the slot', async () => {
      await book('1');
      expect((await join('1')).body).toMatchObject({ code: 'OWN_BOOKING_ON_SLOT' });
    });

    it('refuses a second sign-up on the same slot', async () => {
      await book('1');
      await join('2');
      const response = await join('2', { startsAt: at(tuesday, '10:30') });
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'ALREADY_WAITLISTED' });
    });

    it('applies the booking rules to the slot', async () => {
      await book('1');
      expect((await join('2', { attendees: 9 })).body).toMatchObject({ code: 'OVER_CAPACITY' });
      expect((await join('2', { startsAt: at('2026-11-01', '10:00') })).body).toMatchObject({ code: 'IN_THE_PAST' });
    });

    it('needs the member header', async () => {
      expect((await api.http.post('/waitlist').send(slot)).body).toMatchObject({ code: 'MISSING_MEMBER' });
    });
  });

  describe('when the booking is cancelled', () => {
    let bookingId: number;
    let firstId: number;
    let secondId: number;

    beforeEach(async () => {
      bookingId = idOf(await book('1'));
      firstId = idOf(await join('2'));
      api.clock.current = new Date(at('2026-11-02', '09:20'));
      // Inès s'inscrit après Yanis, sur un créneau qui chevauche le sien.
      secondId = idOf(await join('3', { startsAt: at(tuesday, '10:30'), endsAt: at(tuesday, '11:00') }));
      api.clock.current = new Date(at('2026-11-02', '09:30'));
    });

    it('queues the members in the order they signed up', async () => {
      expect((await entriesOf('3')).body).toMatchObject([{ id: secondId, status: 'waiting', position: 2 }]);
    });

    it('offers the slot to the first member for 30 minutes', async () => {
      await cancel('1', bookingId);
      expect((await entriesOf('2')).body).toMatchObject([
        { id: firstId, status: 'offered', offerExpiresAt: '2026-11-02T09:00:00.000Z' },
      ]);
      expect((await entriesOf('3')).body).toMatchObject([{ id: secondId, status: 'waiting' }]);
    });

    it('keeps the slot for that member: nobody else can book it meanwhile', async () => {
      await cancel('1', bookingId);
      const response = await book('1');
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'ROOM_ALREADY_BOOKED' });
    });

    it('turns the offer into a booking when the member confirms', async () => {
      await cancel('1', bookingId);
      const response = await confirm('2', firstId);
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        room: { id: 1 },
        member: { id: 2 },
        title: 'Atelier client',
        startsAt: '2026-11-03T09:00:00.000Z',
        cancelledAt: null,
      });
      expect((await entriesOf('2')).body).toEqual([]);
      expect((await entriesOf('3')).body).toMatchObject([{ id: secondId, status: 'waiting' }]);
    });

    it('passes the slot to the next member once 30 minutes have gone by', async () => {
      await cancel('1', bookingId);
      api.clock.current = new Date(at('2026-11-02', '10:05'));
      expect((await entriesOf('2')).body).toEqual([]);
      expect((await entriesOf('3')).body).toMatchObject([
        { id: secondId, status: 'offered', offerExpiresAt: '2026-11-02T09:30:00.000Z' },
      ]);
    });

    it('refuses a confirmation once the offer has expired', async () => {
      await cancel('1', bookingId);
      api.clock.current = new Date(at('2026-11-02', '10:00'));
      const response = await confirm('2', firstId);
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'NO_PENDING_OFFER' });
    });

    it('passes the slot to the next member when the first one gives up the offer', async () => {
      await cancel('1', bookingId);
      expect((await withdraw('2', firstId)).status).toBe(204);
      expect((await entriesOf('3')).body).toMatchObject([
        { id: secondId, status: 'offered', offerExpiresAt: '2026-11-02T09:00:00.000Z' },
      ]);
    });
  });

  describe('POST /waitlist/:id/confirm', () => {
    it('refuses while the slot is still taken', async () => {
      await book('1');
      const response = await confirm('2', idOf(await join('2')));
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'NO_PENDING_OFFER' });
    });

    it('refuses the entry of another member', async () => {
      await book('1');
      const response = await confirm('1', idOf(await join('2')));
      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ code: 'NOT_YOUR_WAITLIST_ENTRY' });
    });

    it('answers 404 for an unknown entry', async () => {
      expect((await confirm('1', 42)).status).toBe(404);
    });
  });

  describe('DELETE /waitlist/:id', () => {
    it('takes the member off the waiting list', async () => {
      await book('1');
      const id = idOf(await join('2'));
      expect((await withdraw('2', id)).status).toBe(204);
      expect((await entriesOf('2')).body).toEqual([]);
      expect((await withdraw('2', id)).body).toMatchObject({ code: 'WAITLIST_ENTRY_CLOSED' });
    });

    it('frees the slot when the member gives up the offer and nobody else waits', async () => {
      const bookingId = idOf(await book('1'));
      const id = idOf(await join('2'));
      await cancel('1', bookingId);
      await withdraw('2', id);
      expect((await book('1')).status).toBe(201);
    });

    it('refuses the entry of another member', async () => {
      await book('1');
      const response = await withdraw('1', idOf(await join('2')));
      expect(response.status).toBe(403);
    });
  });

  describe('GET /waitlist', () => {
    it('drops an entry once its slot has started', async () => {
      await book('1');
      await join('2');
      api.clock.current = new Date(at(tuesday, '10:00'));
      expect((await entriesOf('2')).body).toEqual([]);
    });

    it('needs a member', async () => {
      expect((await api.http.get('/waitlist')).body).toMatchObject({ code: 'MISSING_FILTER' });
      expect((await api.http.get('/waitlist?memberId=x')).body).toMatchObject({ code: 'INVALID_FIELD' });
    });
  });
});
