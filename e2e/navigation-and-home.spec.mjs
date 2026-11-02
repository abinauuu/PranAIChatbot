import { test, expect } from '@playwright/test';

test('patient register doctor card navigates to doctor login', async ({ page }) => {
  await page.goto('/patient/register');
  await page.getByRole('button', { name: /i am a doctor/i }).click();
  await expect(page).toHaveURL(/\/doctor\/login/, { timeout: 10_000 });
});

test('doctor login Back to Patient Portal goes to home chat', async ({ page }) => {
  await page.goto('/doctor/login');
  await page.getByRole('link', { name: /back to patient portal/i }).click();
  await expect(page).toHaveURL(/\//);
  await expect(page.getByText(/How would you like to use medbot today\?/i)).toBeVisible();
});

test('home chat shows send control', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^send$/i })).toBeVisible();
});

test('home chat shows document upload control', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTitle('Upload Document')).toBeVisible();
});

test('home exposes language dropdown trigger', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.language-dropdown-trigger').first()).toBeVisible();
});

test('guest history timeline column is visible', async ({ page }) => {
  await page.goto('/patient/history');
  await expect(page.getByText(/^Timeline$/)).toBeVisible();
});

test('patient register preserves redirect query in address bar', async ({ page }) => {
  await page.goto('/patient/register?redirect=%2Fpatient%2Fprofile');
  await expect(page).toHaveURL(/\/patient\/register/);
  const u = new URL(page.url());
  expect(u.searchParams.get('redirect')).toBe('/patient/profile');
});

test('booking register page has back control to home', async ({ page }) => {
  await page.goto('/register');
  await page.getByRole('button', { name: /back/i }).click();
  await expect(page).toHaveURL(/\//);
});
