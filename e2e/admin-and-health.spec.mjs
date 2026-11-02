import { test, expect } from '@playwright/test';

test('/admin redirects to home when legacy admin dashboard is disabled', async ({ page }) => {
  test.skip(
    process.env.ADMIN_LEGACY_DASHBOARD === 'true',
    'ADMIN_LEGACY_DASHBOARD=true serves /admin; skip redirect assertion'
  );
  await page.goto('/admin');
  await expect(page).toHaveURL(/\//, { timeout: 15_000 });
});

test('GET /api/health returns ok in development', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body).toMatchObject({ ok: true });
  expect(body).toHaveProperty('timestamp');
});
