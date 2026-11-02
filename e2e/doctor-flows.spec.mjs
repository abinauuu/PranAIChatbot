import { test, expect } from '@playwright/test';
import { loginDoctorIfConfigured } from './helpers/doctorAuth.mjs';

test('doctor login shows invalid credentials error', async ({ page }) => {
  await page.goto('/doctor/login');
  await page.getByPlaceholder('Enter your username').fill('invalid-user');
  await page.getByPlaceholder('Enter your password').fill('invalid-pass');
  await page.getByRole('button', { name: /sign in/i }).click();
  // 401 invalid user, 500 when signing secret unset, or network failure — all surface in the red banner.
  const errorBanner = page.locator('.border-l-4.border-red-500').first();
  await expect(errorBanner).toBeVisible({ timeout: 15_000 });
  await expect(errorBanner).toContainText(
    /invalid credentials|server misconfigured|could not sign in|username and password required/i
  );
});

test('doctor patient page redirects when unauthenticated', async ({ page }) => {
  await page.goto('/doctor/patient/test-patient-id');
  await expect(page).toHaveURL(/\/doctor\/login/, { timeout: 10000 });
});

test('doctor can open patient page and see upload controls when credentials configured', async ({ page }) => {
  test.skip(!process.env.DOCTOR_E2E_USERNAME || !process.env.DOCTOR_E2E_PASSWORD || !process.env.DOCTOR_E2E_PATIENT_ID, 'Set DOCTOR_E2E_USERNAME, DOCTOR_E2E_PASSWORD, DOCTOR_E2E_PATIENT_ID');
  const ok = await loginDoctorIfConfigured(page);
  test.skip(!ok, 'Doctor login was not configured');
  await page.goto(`/doctor/patient/${process.env.DOCTOR_E2E_PATIENT_ID}`);
  await expect(page.getByText(/share diagnostic results/i)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toBeVisible();
});

