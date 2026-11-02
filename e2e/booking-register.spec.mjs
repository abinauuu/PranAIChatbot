import { test, expect } from '@playwright/test';

test('legacy /register booking page loads hospital selection', async ({ page }) => {
  await page.goto('/register');
  await expect(page).toHaveURL(/\/register/);
  // Waits out "Loading doctors..." while /api/doctors (or EHR bootstrap) runs under parallel workers.
  await expect(page.getByText(/select hospital/i)).toBeVisible({ timeout: 25_000 });
});
