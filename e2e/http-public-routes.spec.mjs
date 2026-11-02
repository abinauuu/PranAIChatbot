import { test, expect } from '@playwright/test';

test.describe('HTML routes return 200', () => {
  for (const path of ['/', '/patient/register', '/doctor/login', '/register', '/patient/history']) {
    test(`GET ${path} responds 200`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
    });
  }
});

test.describe('auth redirect targets', () => {
  test('GET /patient/profile redirects toward register for anonymous clients', async ({
    request,
  }) => {
    const res = await request.get('/patient/profile', { maxRedirects: 0 });
    expect([307, 308, 302, 301]).toContain(res.status());
    const loc = res.headers()['location'] || '';
    expect(loc).toMatch(/patient\/register/);
  });

  test('GET /doctor/dashboard redirects toward doctor login for anonymous clients', async ({
    request,
  }) => {
    const res = await request.get('/doctor/dashboard', { maxRedirects: 0 });
    expect([307, 308, 302, 301]).toContain(res.status());
    const loc = res.headers()['location'] || '';
    expect(loc).toMatch(/doctor\/login/);
  });
});

test.describe('security headers on HTML', () => {
  test('GET / includes X-Content-Type-Options', async ({ request }) => {
    const res = await request.get('/');
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
  });

  test('GET /patient/register includes X-Frame-Options', async ({ request }) => {
    const res = await request.get('/patient/register');
    expect(res.headers()['x-frame-options']).toBeTruthy();
  });
});

test.describe('API JSON content type', () => {
  test('GET /api/hospitals is application/json', async ({ request }) => {
    const res = await request.get('/api/hospitals');
    expect(res.headers()['content-type'] || '').toMatch(/application\/json/);
  });

  test('GET /api/health is application/json', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.headers()['content-type'] || '').toMatch(/application\/json/);
  });
});
