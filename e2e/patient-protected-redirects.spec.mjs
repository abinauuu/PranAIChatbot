import { test } from '@playwright/test';
import { expectUnauthenticatedPatientPathRedirectsToRegister } from './helpers/patientGuard.mjs';

/** Covered separately in patient-vaccination.spec.mjs */
const PROTECTED_PATIENT_PATHS = [
  '/patient/profile',
  '/patient/consent',
  '/patient/appointments',
  '/patient/appointments/book',
  '/patient/surgery',
  '/patient/records',
  '/patient/medications',
  '/patient/chronic',
  '/patient/recovery',
  '/patient/cancer-care',
  '/patient/mental-health',
  '/patient/specialists',
  '/patient/monitor',
  '/patient/instructions',
  '/patient/maternal-health',
];

for (const path of PROTECTED_PATIENT_PATHS) {
  test(`unauthenticated visit to ${path} redirects to patient register with redirect param`, async ({
    page,
  }) => {
    await expectUnauthenticatedPatientPathRedirectsToRegister(page, path);
  });
}
