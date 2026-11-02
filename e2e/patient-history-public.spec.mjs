import { test, expect } from '@playwright/test';

test('public patient history page loads for guests', async ({ page }) => {
  await page.goto('/patient/history');
  await expect(page).toHaveURL(/\/patient\/history/);
  await expect(page.getByRole('heading', { name: /chat history/i })).toBeVisible();
  await expect(page.getByText(/appointments, consultations, and prescriptions/i)).toBeVisible();
});

test('guest history Back to Home navigates to chat shell', async ({ page }) => {
  await page.goto('/patient/history');
  await page.getByRole('button', { name: /back to home/i }).click();
  await expect(page).toHaveURL(/\//);
  await expect(page.getByText(/How would you like to use medbot today\?/i)).toBeVisible();
});
