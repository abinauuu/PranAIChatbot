import { describe, it, expect } from 'vitest';
import { removeEhrHospitalLinkFromPreferences } from '@/lib/removeEhrHospitalLink';

describe('removeEhrHospitalLinkFromPreferences', () => {
  it('returns changed false for empty hospitalId', () => {
    const r = removeEhrHospitalLinkFromPreferences({ ehr: { patientRefsByHospital: { a: {} } } }, '');
    expect(r.changed).toBe(false);
    expect(r.preferences).toBe(null);
  });

  it('removes one hospital and keeps others', () => {
    const prefs = {
      ehr: {
        patientRefsByHospital: {
          h1: { reference: 'Patient/1' },
          h2: { reference: 'Patient/2' },
        },
      },
      other: true,
    };
    const r = removeEhrHospitalLinkFromPreferences(prefs, 'h1');
    expect(r.changed).toBe(true);
    expect(r.preferences.other).toBe(true);
    expect(r.preferences.ehr.patientRefsByHospital.h2.reference).toBe('Patient/2');
    expect(r.preferences.ehr.patientRefsByHospital.h1).toBeUndefined();
    expect(prefs.ehr.patientRefsByHospital.h1).toBeDefined();
  });

  it('returns changed false when hospital not linked', () => {
    const prefs = { ehr: { patientRefsByHospital: { h1: {} } } };
    const r = removeEhrHospitalLinkFromPreferences(prefs, 'missing');
    expect(r.changed).toBe(false);
  });
});
