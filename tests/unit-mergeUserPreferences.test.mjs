import { describe, it, expect } from 'vitest';
import { mergeUserPreferences } from '@/lib/mergeUserPreferences';

describe('mergeUserPreferences', () => {
  it('merges notifications and consent shallowly', () => {
    const out = mergeUserPreferences(
      { notifications: { email: true, sms: false }, consent: { termsAcceptedAt: 'a' } },
      { notifications: { sms: true }, consent: { privacyAcceptedAt: 'b' } }
    );
    expect(out.notifications).toEqual({ email: true, sms: true });
    expect(out.consent).toEqual({ termsAcceptedAt: 'a', privacyAcceptedAt: 'b' });
  });

  it('returns incoming when no existing', () => {
    const out = mergeUserPreferences(null, { notifications: { email: false } });
    expect(out.notifications.email).toBe(false);
  });

  it('merges pediatric.dateOfBirth', () => {
    const out = mergeUserPreferences(
      { pediatric: { dateOfBirth: '2024-01-01' } },
      { pediatric: { dateOfBirth: '2026-06-01' } }
    );
    expect(out.pediatric.dateOfBirth).toBe('2026-06-01');
  });

  it('merges ehr.patientRefsByHospital per hospital id', () => {
    const out = mergeUserPreferences(
      {
        ehr: {
          patientRefsByHospital: {
            h1: { reference: 'Patient/1', linkedAt: 't0' },
          },
        },
      },
      {
        ehr: {
          patientRefsByHospital: {
            h2: { reference: 'Patient/2', linkedAt: 't1' },
          },
        },
      }
    );
    expect(out.ehr.patientRefsByHospital.h1.reference).toBe('Patient/1');
    expect(out.ehr.patientRefsByHospital.h2.reference).toBe('Patient/2');
  });
});
