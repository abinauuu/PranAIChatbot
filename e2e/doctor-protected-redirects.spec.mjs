import { test, expect } from '@playwright/test';

test('doctor dashboard redirects unauthenticated users to doctor login', async ({ page }) => {
  await page.goto('/doctor/dashboard');
  await expect(page).toHaveURL(/\/doctor\/login/, { timeout: 15_000 });
});

test('doctor chronic dashboard redirects unauthenticated users to doctor login', async ({ page }) => {
  await page.goto('/doctor/dashboard/chronic');
  await expect(page).toHaveURL(/\/doctor\/login/, { timeout: 15_000 });
});
