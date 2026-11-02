import { expect } from '@playwright/test';

export async function loginDoctorIfConfigured(page) {
  const username = process.env.DOCTOR_E2E_USERNAME;
  const password = process.env.DOCTOR_E2E_PASSWORD;
  if (!username || !password) return false;

  await page.goto('/doctor/login');
  await page.getByPlaceholder(/username/i).fill(username);
  await page.getByPlaceholder(/password/i).fill(password);
  await page.getByRole('button', { name: /sign in|login/i }).click();
  await expect(page).toHaveURL(/\/doctor\/dashboard|\/doctor\/patient\//, { timeout: 10000 });
  return true;
}

