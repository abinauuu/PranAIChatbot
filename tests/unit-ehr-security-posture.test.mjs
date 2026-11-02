import { describe, it, expect } from 'vitest';
import { computeEhrSecurityPosture } from '@/lib/ehr/securityPosture';

describe('computeEhrSecurityPosture', () => {
  it('reports https and auth for valid bearer hospital', () => {
    const p = computeEhrSecurityPosture([
      {
        id: 'h1',
        fhirBaseUrl: 'https://fhir.example.org/r4',
        auth: { type: 'bearer', token: 'x' },
      },
    ]);
    expect(p.httpsOnly).toBe(true);
    expect(p.hospitalAuthAllConfigured).toBe(true);
    expect(p.hospitalAuthDetails[0].authOk).toBe(true);
  });

  it('fails https when base is http', () => {
    const p = computeEhrSecurityPosture([
      { id: 'h1', fhirBaseUrl: 'http://insecure.example/fhir', auth: { type: 'bearer', token: 'x' } },
    ]);
    expect(p.httpsOnly).toBe(false);
  });

  it('fails auth when bearer token missing', () => {
    const p = computeEhrSecurityPosture([{ id: 'h1', fhirBaseUrl: 'https://a.com/fhir', auth: { type: 'bearer' } }]);
    expect(p.hospitalAuthAllConfigured).toBe(false);
  });
});
