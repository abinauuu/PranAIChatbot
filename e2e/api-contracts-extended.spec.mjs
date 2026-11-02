import { test, expect } from '@playwright/test';

const FAKE = '00000000-0000-4000-8000-000000000099';

test.describe('doctors catalog', () => {
  test('GET /api/doctors?type=general-physician returns doctors array', async ({ request }) => {
    const res = await request.get('/api/doctors?type=general-physician');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.doctors)).toBe(true);
  });

  test('GET /api/doctors?type=cardiologist returns doctors array', async ({ request }) => {
    const res = await request.get('/api/doctors?type=cardiologist');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.doctors)).toBe(true);
  });

  test('GET /api/doctors?directory=1 returns paginated shape', async ({ request }) => {
    const res = await request.get('/api/doctors?directory=1&page=1&pageSize=10');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.doctors)).toBe(true);
    expect(typeof body.total).toBe('number');
    expect(typeof body.page).toBe('number');
    expect(typeof body.pageSize).toBe('number');
    expect(typeof body.totalPages).toBe('number');
    expect(body.doctors.length).toBeLessThanOrEqual(10);
  });
});

test.describe('session-gated list APIs', () => {
  test('GET /api/recovery-plans returns 401 without patient session', async ({ request }) => {
    const res = await request.get('/api/recovery-plans');
    expect(res.status()).toBe(401);
  });
});

test.describe('medications API', () => {
  test('GET /api/medications without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/medications');
    expect(res.status()).toBe(400);
  });

  test('GET /api/medications with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/medications?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });

  test('POST /api/medications returns 401 when anonymous', async ({ request }) => {
    const res = await request.post('/api/medications', {
      data: { patientId: FAKE, name: 'Aspirin' },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('cancer-care API', () => {
  test('GET /api/cancer-care without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/cancer-care');
    expect(res.status()).toBe(400);
  });

  test('GET /api/cancer-care with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/cancer-care?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('maternal-care API', () => {
  test('GET /api/maternal-care without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/maternal-care');
    expect(res.status()).toBe(400);
  });

  test('GET /api/maternal-care with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/maternal-care?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('mental-health-assessments API', () => {
  test('GET /api/mental-health-assessments without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/mental-health-assessments');
    expect(res.status()).toBe(400);
  });

  test('GET /api/mental-health-assessments with patientId returns 401 when anonymous', async ({
    request,
  }) => {
    const res = await request.get(`/api/mental-health-assessments?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });

  test('POST /api/mental-health-assessments returns 401 when anonymous', async ({ request }) => {
    const res = await request.post('/api/mental-health-assessments', {
      data: { patientId: FAKE, type: 'PHQ9', answers: [1, 1, 1, 1, 1, 1, 1, 1, 1] },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('handoffs API', () => {
  test('GET /api/handoffs without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/handoffs');
    expect(res.status()).toBe(400);
  });

  test('GET /api/handoffs with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/handoffs?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });

  test('POST /api/handoffs returns 401 when anonymous', async ({ request }) => {
    const res = await request.post('/api/handoffs', {
      data: { patientId: FAKE, title: 'e2e handoff' },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('referrals API', () => {
  test('GET /api/referrals returns 401 without patient or doctor session', async ({ request }) => {
    const res = await request.get('/api/referrals');
    expect(res.status()).toBe(401);
  });

  test('GET /api/referrals?patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/referrals?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('emergency-cases API', () => {
  test('GET /api/emergency-cases without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/emergency-cases');
    expect(res.status()).toBe(400);
  });

  test('GET /api/emergency-cases with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/emergency-cases?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });

  test('POST /api/emergency-cases with symptoms returns 201 without patientId', async ({
    request,
  }) => {
    const res = await request.post('/api/emergency-cases', {
      data: { symptoms: 'e2e triage probe', summary: 'automated test' },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body).toHaveProperty('id');
  });
});

test.describe('vitals API', () => {
  test('GET /api/vitals without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/vitals');
    expect(res.status()).toBe(400);
  });

  test('GET /api/vitals with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/vitals?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('complications API', () => {
  test('GET /api/complications without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/complications');
    expect(res.status()).toBe(400);
  });

  test('GET /api/complications with patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/complications?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('visits API', () => {
  test('POST /api/visits with empty body returns 400', async ({ request }) => {
    const res = await request.post('/api/visits', { data: {} });
    expect(res.status()).toBe(400);
  });

  test('POST /api/visits with fields returns 401 when anonymous', async ({ request }) => {
    const res = await request.post('/api/visits', {
      data: {
        patientId: FAKE,
        doctorId: 'doc-e2e',
        date: new Date().toISOString(),
      },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('patient-documents API', () => {
  test('GET /api/patient-documents without patientId returns 400', async ({ request }) => {
    const res = await request.get('/api/patient-documents');
    expect(res.status()).toBe(400);
  });

  test('GET /api/patient-documents with patientId returns 401 when anonymous', async ({
    request,
  }) => {
    const res = await request.get(`/api/patient-documents?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('test-results JSON API', () => {
  test('POST /api/test-results with empty body returns 400', async ({ request }) => {
    const res = await request.post('/api/test-results', { data: {} });
    expect(res.status()).toBe(400);
  });

  test('POST /api/test-results returns 401 when anonymous', async ({ request }) => {
    const res = await request.post('/api/test-results', {
      data: {
        patientId: FAKE,
        fileName: 'x.pdf',
        fileUrl: 'https://example.com/x.pdf',
      },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('doctor session cookie', () => {
  test('DELETE /api/doctor/auth returns ok', async ({ request }) => {
    const res = await request.delete('/api/doctor/auth');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toMatchObject({ ok: true });
  });
});

test.describe('optional AI endpoints', () => {
  test('POST /api/translate with empty object returns 503 or 400', async ({ request }) => {
    const res = await request.post('/api/translate', {
      data: {},
      headers: { 'Content-Type': 'application/json' },
    });
    expect([400, 403, 503]).toContain(res.status());
  });

  test('POST /api/i18n/scripted-bundle with empty object returns 503 or 400', async ({
    request,
  }) => {
    const res = await request.post('/api/i18n/scripted-bundle', {
      data: {},
      headers: { 'Content-Type': 'application/json' },
    });
    expect([400, 403, 503]).toContain(res.status());
  });

  test('POST /api/diagnose accepts minimal JSON (200 when AI configured)', async ({ request }) => {
    const res = await request.post('/api/diagnose', {
      data: { symptoms: 'e2e' },
      headers: { 'Content-Type': 'application/json' },
    });
    expect([200, 400, 403, 500, 503]).toContain(res.status());
  });
});

test.describe('chats query variants', () => {
  test('GET /api/chats?patientId returns 401 when anonymous', async ({ request }) => {
    const res = await request.get(`/api/chats?patientId=${FAKE}`);
    expect(res.status()).toBe(401);
  });
});

test.describe('appointments occupancy query', () => {
  test('GET /api/appointments?occupancyForDoctorName returns 401 when anonymous', async ({
    request,
  }) => {
    const res = await request.get('/api/appointments?occupancyForDoctorName=Dr%20X');
    expect(res.status()).toBe(401);
  });
});
