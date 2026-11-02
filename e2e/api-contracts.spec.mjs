import { test, expect } from '@playwright/test';

const FAKE_PATIENT_ID = '00000000-0000-4000-8000-000000000099';

test.describe('public and catalog APIs', () => {
  test('GET /api/hospitals returns hospital list shape', async ({ request }) => {
    const res = await request.get('/api/hospitals');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.hospitals)).toBe(true);
    expect(body.ehr).toBeDefined();
  });

  test('GET /api/providers returns provider bundle shape', async ({ request }) => {
    const res = await request.get('/api/providers?hospitalId=nonexistent-e2e-hospital');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty('providers');
    expect(Array.isArray(body.providers)).toBe(true);
  });

  test('GET /api/availability/slots returns slots bundle shape', async ({ request }) => {
    const res = await request.get(
      '/api/availability/slots?hospitalId=h1&providerId=p1&date=2030-01-01'
    );
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty('slots');
    expect(Array.isArray(body.slots)).toBe(true);
    expect(body.cache).toBeDefined();
  });
});

test.describe('unauthenticated API denials', () => {
  test('GET /api/chats returns 401 without session', async ({ request }) => {
    const res = await request.get('/api/chats');
    expect(res.status()).toBe(401);
  });

  test('GET /api/appointments returns 401 without session', async ({ request }) => {
    const res = await request.get('/api/appointments');
    expect(res.status()).toBe(401);
  });

  test('POST /api/appointments returns 401 without session', async ({ request }) => {
    const res = await request.post('/api/appointments', {
      data: { doctorName: 'x', slot: 'y' },
    });
    expect(res.status()).toBe(401);
  });

  test('GET /api/patients without id or mobile returns 400', async ({ request }) => {
    const res = await request.get('/api/patients');
    expect(res.status()).toBe(400);
  });

  test('GET /api/patients for unknown id returns 404', async ({ request }) => {
    const res = await request.get(`/api/patients?id=${FAKE_PATIENT_ID}`);
    expect(res.status()).toBe(404);
  });

  test('GET /api/doctor/me returns 401 without doctor cookie', async ({ request }) => {
    const res = await request.get('/api/doctor/me');
    expect(res.status()).toBe(401);
  });

  test('POST /api/doctor/auth without credentials returns 400', async ({ request }) => {
    const res = await request.post('/api/doctor/auth', { data: {} });
    expect(res.status()).toBe(400);
  });

  test('POST /api/insurance/verify returns 401 without patient session', async ({ request }) => {
    const res = await request.post('/api/insurance/verify', { data: {} });
    expect(res.status()).toBe(401);
  });
});

test.describe('patient-scoped APIs (validation and auth)', () => {
  test('GET /api/vaccinations without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/vaccinations');
    expect(res.status()).toBe(400);
  });

  test('GET /api/vaccinations with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/vaccinations?patientId=${FAKE_PATIENT_ID}`);
    expect(res.status()).toBe(401);
  });

  test('GET /api/prescriptions without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/prescriptions');
    expect(res.status()).toBe(400);
  });

  test('GET /api/prescriptions with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/prescriptions?patientId=${FAKE_PATIENT_ID}`);
    expect(res.status()).toBe(401);
  });

  test('GET /api/test-results without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/test-results');
    expect(res.status()).toBe(400);
  });

  test('GET /api/test-results with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/test-results?patientId=${FAKE_PATIENT_ID}`);
    expect(res.status()).toBe(401);
  });

  test('GET /api/followups without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/followups');
    expect(res.status()).toBe(400);
  });

  test('GET /api/followups with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/followups?patientId=${FAKE_PATIENT_ID}`);
    expect(res.status()).toBe(401);
  });

  test('GET /api/instructions without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/instructions');
    expect(res.status()).toBe(400);
  });

  test('GET /api/instructions with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/instructions?patientId=${FAKE_PATIENT_ID}`);
    expect(res.status()).toBe(401);
  });

  test('GET /api/visits without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/visits');
    expect(res.status()).toBe(400);
  });

  test('GET /api/visits with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/visits?patientId=${FAKE_PATIENT_ID}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('legacy and session endpoints', () => {
  test('POST /api/auth/login is deprecated with 410', async ({ request }) => {
    const res = await request.post('/api/auth/login', { data: {} });
    expect(res.status()).toBe(410);
  });

  test('GET /api/auth/session returns 200 for anonymous clients', async ({ request }) => {
    const res = await request.get('/api/auth/session');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toBeDefined();
  });

  test('POST /api/patients with empty JSON returns 400', async ({ request }) => {
    const res = await request.post('/api/patients', { data: {} });
    expect(res.status()).toBe(400);
  });
});

test.describe('observability', () => {
  test('POST /api/metrics/vitals accepts empty body (204 when server log off)', async ({ request }) => {
    const res = await request.post('/api/metrics/vitals', { data: {} });
    expect([204, 200]).toContain(res.status());
  });
});
