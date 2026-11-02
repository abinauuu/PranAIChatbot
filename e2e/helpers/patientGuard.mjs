import { expect } from '@playwright/test';

/**
 * Unauthenticated visits to /patient/* (except register + public history) should land on
 * /patient/register with ?redirect=<pathname>.
 */
export async function expectUnauthenticatedPatientPathRedirectsToRegister(page, pathname) {
  await page.goto(pathname);
  await expect(page).toHaveURL(/\/patient\/register/, { timeout: 15_000 });
  const u = new URL(page.url());
  expect(u.searchParams.get('redirect')).toBe(pathname);
}
