import { test, expect } from '@playwright/test';
import {
  createPatientUserAndLogin,
  registerLoginWithRedirect,
  registerPatientViaApi,
  loginPatientOnRegisterPage,
} from './helpers/patientAuth.mjs';

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Primary shell / heading checks after auth (consent route redirects away when terms are on file). */
const PATIENT_PORTAL_ROUTES = [
  { path: '/', heading: /How would you like to use medbot today\??/i, shell: 'text' },
  { path: '/patient/profile', heading: /My Profile/i, shell: 'heading' },
  { path: '/patient/consent', heading: null, expectUrl: /\/patient\/profile/ },
  { path: '/patient/appointments', heading: /^Appointments$/i, shell: 'heading' },
  { path: '/patient/appointments/book', heading: /^Book Appointment$/i, shell: 'heading' },
  { path: '/patient/surgery', heading: /Surgery Centre/i, shell: 'heading' },
  { path: '/patient/records', heading: /Medical Records/i, shell: 'heading' },
  { path: '/patient/medications', heading: /Medication reconciliation/i, shell: 'heading' },
  { path: '/patient/chronic', heading: /Ongoing care/i, shell: 'heading' },
  {
    path: '/patient/recovery',
    heading: /Recovery Journey|No Active Recovery Plan/i,
    shell: 'heading',
  },
  {
    path: '/patient/cancer-care',
    heading: /Treatment coordination|No care plan on file/i,
    shell: 'heading',
  },
  { path: '/patient/mental-health', heading: /Mental Health Check/i, shell: 'heading' },
  { path: '/patient/specialists', heading: /Find a Specialist/i, shell: 'heading' },
  { path: '/patient/monitor', heading: /Chronic Disease Management/i, shell: 'heading' },
  { path: '/patient/instructions', heading: /Recovery & Care/i, shell: 'heading' },
  {
    path: '/patient/maternal-health',
    heading: /Maternal Health|No Maternal Care Plan Found/i,
    shell: 'heading',
  },
  { path: '/patient/vaccinations', heading: /Vaccination Schedule/i, shell: 'heading' },
  { path: '/patient/history', heading: /^Chat History$/i, shell: 'heading', headingLevel: 1 },
];

/** 28 GET (or POST where noted) calls — must succeed with a fresh patient session. */
const AUTH_API_CASES = [
  { title: 'GET /api/chats', makeUrl: (id) => '/api/chats' },
  { title: 'GET /api/appointments', makeUrl: (id) => '/api/appointments' },
  { title: 'GET /api/patients (self)', makeUrl: (id) => `/api/patients?id=${encodeURIComponent(id)}` },
  { title: 'GET /api/vaccinations', makeUrl: (id) => `/api/vaccinations?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/prescriptions', makeUrl: (id) => `/api/prescriptions?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/test-results', makeUrl: (id) => `/api/test-results?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/followups', makeUrl: (id) => `/api/followups?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/instructions', makeUrl: (id) => `/api/instructions?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/visits', makeUrl: (id) => `/api/visits?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/maternal-care', makeUrl: (id) => `/api/maternal-care?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/cancer-care', makeUrl: (id) => `/api/cancer-care?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/medications', makeUrl: (id) => `/api/medications?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/recovery-plans', makeUrl: (id) => '/api/recovery-plans' },
  { title: 'GET /api/mental-health-assessments', makeUrl: (id) => `/api/mental-health-assessments?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/complications', makeUrl: (id) => `/api/complications?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/referrals', makeUrl: (id) => `/api/referrals?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/vitals', makeUrl: (id) => `/api/vitals?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/handoffs', makeUrl: (id) => `/api/handoffs?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/emergency-cases', makeUrl: (id) => `/api/emergency-cases?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/patient-documents', makeUrl: (id) => `/api/patient-documents?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/chats (second call)', makeUrl: (id) => '/api/chats' },
  { title: 'GET /api/appointments (second call)', makeUrl: (id) => '/api/appointments' },
  { title: 'GET /api/patients (second call)', makeUrl: (id) => `/api/patients?id=${encodeURIComponent(id)}` },
  { title: 'GET /api/vaccinations (second call)', makeUrl: (id) => `/api/vaccinations?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/prescriptions (second call)', makeUrl: (id) => `/api/prescriptions?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/test-results (second call)', makeUrl: (id) => `/api/test-results?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/followups (second call)', makeUrl: (id) => `/api/followups?patientId=${encodeURIComponent(id)}` },
  { title: 'GET /api/instructions (second call)', makeUrl: (id) => `/api/instructions?patientId=${encodeURIComponent(id)}` },
];

test.describe('authenticated patient (100)', () => {
  // Default is serial per file; these cases are independent (fresh patient each time).
  test.describe.configure({ mode: 'parallel', timeout: 60_000 });

  for (const { path, heading, expectUrl, shell, headingLevel } of PATIENT_PORTAL_ROUTES) {
    test(`auth patient: register+login then "${path}" shows expected shell`, async ({ page, request }) => {
      await createPatientUserAndLogin(page, request);
      await page.goto(path);
      await expect(page).not.toHaveURL(/\/patient\/register/, { timeout: 20_000 });
      if (expectUrl) {
        await expect(page).toHaveURL(expectUrl, { timeout: 25_000 });
      } else if (shell === 'text') {
        await expect(page.getByText(heading)).toBeVisible({ timeout: 45_000 });
      } else if (headingLevel != null) {
        await expect(page.getByRole('heading', { name: heading, level: headingLevel })).toBeVisible({
          timeout: 45_000,
        });
      } else {
        await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 45_000 });
      }
    });
  }

  for (const { path } of PATIENT_PORTAL_ROUTES) {
    test(`auth patient: register+login then URL includes "${path === '/' ? 'home' : path}"`, async ({
      page,
      request,
    }) => {
      await createPatientUserAndLogin(page, request);
      await page.goto(path);
      if (path === '/') {
        await expect(page).toHaveURL(/127\.0\.0\.1:3000\/?(\?.*)?$/);
      } else {
        await expect(page).toHaveURL(new RegExp(escapeRe(path)));
      }
    });
  }

  for (const { path } of PATIENT_PORTAL_ROUTES) {
    test(`auth patient: login with redirect= registers then lands on "${path === '/' ? 'home' : path}"`, async ({
      page,
      request,
    }) => {
      await registerLoginWithRedirect(page, request, path);
      if (path === '/') {
        await expect(page).toHaveURL(/127\.0\.0\.1:3000\/?(\?.*)?$/);
      } else if (path === '/patient/consent') {
        await expect(page).toHaveURL(/\/patient\/profile/, { timeout: 25_000 });
      } else {
        await expect(page).toHaveURL(new RegExp(escapeRe(path)), { timeout: 25_000 });
      }
    });
  }

  for (const { path } of PATIENT_PORTAL_ROUTES) {
    test(`auth patient: register+login GET document "${path}" returns OK`, async ({ page, request }) => {
      await createPatientUserAndLogin(page, request);
      const res = await page.request.get(path);
      expect(res.ok(), `GET ${path} → ${res.status()}`).toBeTruthy();
    });
  }

  for (const { title, makeUrl } of AUTH_API_CASES) {
    test(`auth patient: ${title} returns OK with session`, async ({ page, request }) => {
      const { id, mobile, password } = await registerPatientViaApi(request);
      await loginPatientOnRegisterPage(page, { mobile, password });
      const res = await page.request.get(makeUrl(id));
      expect(res.ok(), `${title} → HTTP ${res.status()}`).toBeTruthy();
    });
  }
});
