import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

describe('GET /closed-days', () => {
  let api: TestApp | undefined;

  afterEach(async () => {
    await api?.app.close();
  });

  it('gives the public holiday of the day', async () => {
    api = await createTestApp(new Date('2026-11-02T08:00:00Z'));
    const response = await api.http.get('/closed-days?date=2026-12-25');
    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ date: '2026-12-25', reason: 'Jour de Noël' }]);
  });

  it('is empty on an open day', async () => {
    api = await createTestApp(new Date('2026-11-02T08:00:00Z'));
    const response = await api.http.get('/closed-days?date=2026-12-24');
    expect(response.body).toEqual([]);
  });

  it('is empty when the public holidays have never been read', async () => {
    api = await createTestApp(new Date('2026-11-02T08:00:00Z'), () => Promise.reject(new Error('timeout')));
    const response = await api.http.get('/closed-days?date=2026-12-25');
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it('refuses a missing or invalid date', async () => {
    api = await createTestApp(new Date('2026-11-02T08:00:00Z'));
    expect((await api.http.get('/closed-days')).body).toMatchObject({ code: 'INVALID_DATE', field: 'date' });
    expect((await api.http.get('/closed-days?date=2026-02-30')).body).toMatchObject({ code: 'INVALID_DATE' });
  });
});
