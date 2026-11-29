import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

// Novembre : Paris est à UTC+1.
const at = (date: string, time: string) => `${date}T${time}:00+01:00`;
const tuesday = '2026-11-03';

const slotOf = (overrides: Record<string, unknown> = {}) => ({
  roomId: 1,
  title: 'Point hebdo',
  attendees: 4,
  startsAt: at(tuesday, '10:00'),
  endsAt: at(tuesday, '11:00'),
  ...overrides,
});

describe('waitlist', () => {
  let api: TestApp;

  const book = (memberId: string, overrides: Record<string, unknown> = {}) =>
    api.http.post('/bookings').set('X-Member-Id', memberId).send(slotOf(overrides));
  const join = (memberId: string, overrides: Record<string, unknown> = {}) =>
    api.http.post('/waitlist').set('X-Member-Id', memberId).send(slotOf(overrides));
  const cancel = (memberId: string, id: number) => api.http.delete(`/bookings/${id}`).set('X-Member-Id', memberId);
  const entriesOf = async (memberId: number) =>
    (await api.http.get(`/waitlist?memberId=${memberId}`)).body as { id: number; status: string }[];
  const idOf = (response: { body: unknown }) => (response.body as { id: number }).id;

  beforeEach(async () => {
    api = await createTestApp(new Date(at('2026-11-02', '09:10')));
  });

  afterEach(async () => {
    await api.app.close();
  });

  describe('POST /waitlist', () => {
    it('puts the member on the waitlist of a booked slot', async () => {
      await book('1');
      const response = await join('2', { startsAt: at(tuesday, '10:30'), endsAt: at(tuesday, '11:30') });
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        room: { id: 1, name: 'La Serre' },
        member: { id: 2, fullName: 'Yanis Benali' },
        title: 'Point hebdo',
        startsAt: '2026-11-03T09:30:00.000Z',
        status: 'waiting',
        offerExpiresAt: null,
      });
    });

    it('refuses a free slot: the member books it instead', async () => {
      const response = await join('2');
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'SLOT_AVAILABLE' });
    });

    it('refuses a second entry of the same member on the same slot', async () => {
      await book('1');
      await join('2');
      expect((await join('2')).body).toMatchObject({ code: 'ALREADY_ON_WAITLIST' });
    });

    it('applies the booking rules', async () => {
      await book('1');
      expect((await join('2', { attendees: 9 })).body).toMatchObject({ code: 'OVER_CAPACITY' });
      expect((await join('2', { title: '' })).body).toMatchObject({ code: 'INVALID_FIELD', field: 'title' });
      expect((await api.http.post('/waitlist').send(slotOf())).body).toMatchObject({ code: 'MISSING_MEMBER' });
    });
  });

  describe('when the booking is cancelled', () => {
    let bookingId: number;

    beforeEach(async () => {
      bookingId = idOf(await book('1'));
    });

    it('offers the slot to the first member on the list, for 30 minutes', async () => {
      await join('2');
      await cancel('1', bookingId);
      expect(await entriesOf(2)).toMatchObject([{ status: 'offered', offerExpiresAt: '2026-11-02T08:40:00.000Z' }]);
    });

    it('holds the slot for that member: nobody else can book it', async () => {
      await join('2');
      await cancel('1', bookingId);
      const response = await book('1');
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: 'SLOT_ON_HOLD' });
    });

    it('books the slot when the member confirms', async () => {
      const entryId = idOf(await join('2'));
      await cancel('1', bookingId);
      const response = await api.http.post(`/waitlist/${entryId}/confirm`).set('X-Member-Id', '2');
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        member: { id: 2 },
        room: { id: 1 },
        title: 'Point hebdo',
        startsAt: '2026-11-03T09:00:00.000Z',
        cancelledAt: null,
      });
      expect(await entriesOf(2)).toEqual([]);
      expect(api.waitlist.entries[0]).toMatchObject({ status: 'confirmed', bookingId: idOf(response) });
    });

    it('passes the slot to the next member after 30 minutes without confirmation', async () => {
      const first = idOf(await join('2'));
      api.clock.current = new Date(at('2026-11-02', '09:15'));
      await join('1');
      await cancel('1', bookingId);

      api.clock.current = new Date(at('2026-11-02', '09:45'));
      expect(await entriesOf(2)).toEqual([]);
      expect(await entriesOf(1)).toMatchObject([{ status: 'offered', offerExpiresAt: '2026-11-02T09:15:00.000Z' }]);

      const late = await api.http.post(`/waitlist/${first}/confirm`).set('X-Member-Id', '2');
      expect(late.body).toMatchObject({ code: 'NO_PENDING_OFFER' });
    });

    it('frees the slot for everybody when nobody is left on the list', async () => {
      await join('2');
      await cancel('1', bookingId);
      api.clock.current = new Date(at('2026-11-02', '09:40'));
      expect((await book('1')).status).toBe(201);
    });

    it('only lets the member on the list confirm', async () => {
      const entryId = idOf(await join('2'));
      await cancel('1', bookingId);
      const response = await api.http.post(`/waitlist/${entryId}/confirm`).set('X-Member-Id', '1');
      expect(response.status).toBe(403);
    });
  });

  describe('GET /waitlist', () => {
    it('gives the open entries of a member, by start', async () => {
      await book('1', { startsAt: at(tuesday, '14:00'), endsAt: at(tuesday, '15:00') });
      await book('1');
      await join('2', { startsAt: at(tuesday, '14:00'), endsAt: at(tuesday, '15:00') });
      await join('2');
      const entries = (await api.http.get('/waitlist?memberId=2')).body as { startsAt: string }[];
      expect(entries.map((entry) => entry.startsAt)).toEqual(['2026-11-03T09:00:00.000Z', '2026-11-03T13:00:00.000Z']);
      expect(await entriesOf(1)).toEqual([]);
    });

    it('drops an entry once its slot has started', async () => {
      await book('1');
      await join('2');
      api.clock.current = new Date(at(tuesday, '10:00'));
      expect(await entriesOf(2)).toEqual([]);
    });

    it('requires a valid member', async () => {
      expect((await api.http.get('/waitlist')).body).toMatchObject({ code: 'MISSING_FILTER' });
      expect((await api.http.get('/waitlist?memberId=me')).body).toMatchObject({ field: 'memberId' });
    });
  });

  describe('DELETE /waitlist/:id', () => {
    it('takes the member off the list and offers the slot to the next one', async () => {
      const bookingId = idOf(await book('1'));
      const first = idOf(await join('2'));
      await api.http
        .post('/waitlist')
        .set('X-Member-Id', '1')
        .send(slotOf({ title: 'Autre' }));
      await cancel('1', bookingId);

      const response = await api.http.delete(`/waitlist/${first}`).set('X-Member-Id', '2');
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: 'withdrawn' });
      expect(await entriesOf(1)).toMatchObject([{ status: 'offered' }]);
    });

    it('only lets the member on the list withdraw, once', async () => {
      await book('1');
      const entryId = idOf(await join('2'));
      expect((await api.http.delete(`/waitlist/${entryId}`).set('X-Member-Id', '1')).status).toBe(403);
      await api.http.delete(`/waitlist/${entryId}`).set('X-Member-Id', '2');
      expect((await api.http.delete(`/waitlist/${entryId}`).set('X-Member-Id', '2')).body).toMatchObject({
        code: 'WAITLIST_ENTRY_CLOSED',
      });
      expect((await api.http.delete('/waitlist/99').set('X-Member-Id', '2')).status).toBe(404);
    });
  });
});
