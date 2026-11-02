import { describe, it, expect } from 'vitest';
import { buildPatientIdentifierQueryParam } from '@/lib/ehr/patientResolve.js';

describe('buildPatientIdentifierQueryParam', () => {
  it('builds system|value when system set', () => {
    expect(buildPatientIdentifierQueryParam('http://hospital/mrn', '12345')).toBe(
      'identifier=' + encodeURIComponent('http://hospital/mrn|12345')
    );
  });

  it('builds value-only when system omitted', () => {
    expect(buildPatientIdentifierQueryParam(null, '12345')).toBe(
      'identifier=' + encodeURIComponent('12345')
    );
  });

  it('returns null for empty value', () => {
    expect(buildPatientIdentifierQueryParam(null, '  ')).toBe(null);
  });
});
