import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

describe('GET /closed-days', () => {
  let api: TestApp;

  beforeEach(async () => {
    api = await createTestApp(new Date('2026-11-02T09:10:00+01:00'));
  });

  afterEach(async () => {
    await api.app.close();
  });

  it('lists the public holidays of the period as closed days', async () => {
    const response = await api.http.get('/closed-days?from=2026-11-01&to=2026-11-30');
    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      { date: '2026-11-01', reason: 'Toussaint' },
      { date: '2026-11-11', reason: 'Armistice' },
    ]);
  });

  it('gives the closure of a single day', async () => {
    const response = await api.http.get('/closed-days?from=2026-12-25&to=2026-12-25');
    expect(response.body).toEqual([{ date: '2026-12-25', reason: 'Jour de Noël' }]);
  });

  it('keeps the last known list when the public API does not answer', async () => {
    await api.http.get('/closed-days?from=2026-11-01&to=2026-11-30');
    api.holidays.current = new Error('timeout');
    api.clock.current = new Date('2026-11-03T09:10:00+01:00');
    const response = await api.http.get('/closed-days?from=2026-11-11&to=2026-11-11');
    expect(api.holidays.fetches).toBe(2);
    expect(response.body).toEqual([{ date: '2026-11-11', reason: 'Armistice' }]);
  });

  it.each([
    ['', 'from'],
    ['from=2026-11-01', 'to'],
    ['from=2026-11-31&to=2026-12-01', 'from'],
    ['from=2026-11-10&to=2026-11-01', 'to'],
    ['from=2026-01-01&to=2027-01-02', 'to'],
  ])('refuses the period ?%s', async (query, field) => {
    const response = await api.http.get(`/closed-days?${query}`);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'INVALID_DATE', field });
  });
});
