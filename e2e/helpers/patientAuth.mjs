import { randomInt } from 'node:crypto';
import { expect } from '@playwright/test';

/** Must match server `getRequiredTermsVersion()` (see lib/termsConsent.js). */
export function e2eTermsVersion() {
  return (
    process.env.TERMS_VERSION?.trim() ||
    process.env.NEXT_PUBLIC_TERMS_VERSION?.trim() ||
    '1.0'
  );
}

function uniqueMobile() {
  const n = `${Date.now()}${randomInt(1e9, 1e10 - 1)}`.replace(/\D/g, '');
  return `9${n}`.slice(0, 15);
}

/**
 * Register a new patient via public POST /api/patients (same contract as the register wizard).
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {{ name?: string; password?: string; mobile?: string }} [overrides]
 */
export async function registerPatientViaApi(request, overrides = {}) {
  const mobile = overrides.mobile ?? uniqueMobile();
  const password = overrides.password ?? `E2ePass!${mobile.slice(-6)}`;
  const name = overrides.name ?? `E2E Patient ${mobile.slice(-4)}`;

  const payload = {
    name,
    age: '31',
    mobile,
    password,
    email: null,
    medicalHistory: {
      chronicConditions: [],
      allergies: [],
      surgeries: [],
    },
    consent: {
      accepted: true,
      signedBy: name,
      version: e2eTermsVersion(),
      timestamp: new Date().toISOString(),
    },
  };

  const res = await request.post('/api/patients', {
    data: payload,
    headers: { 'Content-Type': 'application/json' },
  });

  expect([200, 201], `registerPatientViaApi got ${res.status()}`).toContain(res.status());

  const body = await res.json();
  expect(body?.id, 'registration response should include user id').toBeTruthy();
  expect(body?.mobile).toBe(mobile);

  return { id: body.id, name, mobile, password };
}

/**
 * UI login on /patient/register (Existing User → credentials).
 * @param {import('@playwright/test').Page} page
 * @param {{ mobile: string; password: string }} creds
 */
export async function loginPatientOnRegisterPage(page, { mobile, password }) {
  await page.goto('/patient/register');
  await page.getByRole('button', { name: /i am a patient/i }).click();
  await page.getByRole('button', { name: /existing user\? login/i }).click();
  await page.getByPlaceholder('e.g. 9876543210').fill(mobile);
  await page.getByPlaceholder('Enter your password').fill(password);
  await page.getByRole('button', { name: /^login$/i }).click();
  await expect(page).not.toHaveURL(/\/patient\/register/, { timeout: 20_000 });
}

/**
 * Create a fresh patient via API, then sign in through the browser (covers full auth cookie path).
 */
export async function createPatientUserAndLogin(page, request, overrides = {}) {
  const creds = await registerPatientViaApi(request, overrides);
  await loginPatientOnRegisterPage(page, creds);
  return creds;
}

/**
 * Register via API, open register with ?redirect=, then log in — should land on `redirectPath`.
 */
export async function registerLoginWithRedirect(page, request, redirectPath, overrides = {}) {
  const creds = await registerPatientViaApi(request, overrides);
  const q = encodeURIComponent(redirectPath);
  await page.goto(`/patient/register?redirect=${q}`);
  await page.getByRole('button', { name: /i am a patient/i }).click();
  await page.getByRole('button', { name: /existing user\? login/i }).click();
  await page.getByPlaceholder('e.g. 9876543210').fill(creds.mobile);
  await page.getByPlaceholder('Enter your password').fill(creds.password);
  await page.getByRole('button', { name: /^login$/i }).click();
  await expect(page).not.toHaveURL(/\/patient\/register/, { timeout: 20_000 });
  return creds;
}
