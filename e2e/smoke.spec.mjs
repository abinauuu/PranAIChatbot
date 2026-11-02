import { test, expect } from '@playwright/test';

async function assertNoHorizontalOverflow(page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
}

test('home page loads chat shell', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/medbot/i);
  await expect(page.getByText(/How would you like to use medbot today\?/i)).toBeVisible();
});

test('patient register page loads', async ({ page }) => {
  await page.goto('/patient/register');
  await expect(page).toHaveURL(/\/patient\/register/);
});

test('patient register shows role selection', async ({ page }) => {
  await page.goto('/patient/register');
  await expect(page.getByRole('heading', { name: /which best describes you/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /i am a patient/i })).toBeVisible();
});

test('patient register patient path reveals auth mode toggle', async ({ page }) => {
  await page.goto('/patient/register');
  await page.getByRole('button', { name: /i am a patient/i }).click();
  await expect(page.getByRole('button', { name: /new user\? register/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /existing user\? login/i })).toBeVisible();
});

test('doctor login page shows portal heading and sign-in control', async ({ page }) => {
  await page.goto('/doctor/login');
  await expect(page.getByRole('heading', { name: /doctor portal/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  await expect(page.getByPlaceholder('Enter your username')).toBeVisible();
});

test('doctor login offers link back to patient entry', async ({ page }) => {
  await page.goto('/doctor/login');
  await expect(page.getByRole('link', { name: /back to patient portal/i })).toBeVisible();
});

test('home has no horizontal overflow on narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page).toHaveTitle(/medbot/i);
  await assertNoHorizontalOverflow(page);
});

test('patient register has no horizontal overflow on narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/patient/register');
  await assertNoHorizontalOverflow(page);
});

test('doctor login has no horizontal overflow on narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/doctor/login');
  await assertNoHorizontalOverflow(page);
});

