import { test, expect } from '@playwright/test';

test('vaccinations page redirects unauthenticated users to register', async ({ page }) => {
  await page.goto('/patient/vaccinations');
  await expect(page).toHaveURL(/\/patient\/register/, { timeout: 10000 });
});

test('vaccination scheduling UI is available for authenticated test users when configured', async ({ page }) => {
  test.skip(!process.env.PATIENT_E2E_VACCINATION_URL, 'Set PATIENT_E2E_VACCINATION_URL to an authenticated vaccination page URL');
  await page.goto(process.env.PATIENT_E2E_VACCINATION_URL);
  await expect(page.getByText(/vaccination schedule/i)).toBeVisible();
  await expect(page.getByText(/book vaccination/i)).toBeVisible();
});

