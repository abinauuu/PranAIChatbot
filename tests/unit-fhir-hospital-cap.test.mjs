import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('EHR hospital cap', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('exposes at most five hospitals from env JSON', async () => {
    const six = Array.from({ length: 6 }, (_, i) => ({
      id: `h${i}`,
      name: `Hospital ${i}`,
      fhirBaseUrl: `https://ehr.example.com/${i}/fhir`,
    }));
    vi.stubEnv('EHR_HOSPITALS_JSON', JSON.stringify(six));
    const { getConfiguredHospitals, getEhrHospitalConfigSummary, EHR_MAX_HOSPITALS } = await import(
      '@/lib/ehr/fhirClient'
    );
    expect(EHR_MAX_HOSPITALS).toBe(5);
    expect(getConfiguredHospitals()).toHaveLength(5);
    const s = getEhrHospitalConfigSummary();
    expect(s.totalInEnv).toBe(6);
    expect(s.capped).toBe(true);
    vi.unstubAllEnvs();
  });
});
