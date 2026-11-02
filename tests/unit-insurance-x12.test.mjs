import { describe, it, expect } from 'vitest';
import { buildEligibility270Envelope, lift271ToEligibilityRaw } from '../lib/insurance/x12Envelope.js';

describe('insurance x12 envelope', () => {
  it('builds 270 semantic JSON', () => {
    const env = buildEligibility270Envelope({
      memberId: 'M1',
      payerId: 'PAYERX',
      patientId: 'u1',
      dateOfService: '2026-03-01',
      groupNumber: 'G99',
    });
    expect(env.transactionSetId).toBe('270');
    expect(env.subscriber.memberId).toBe('M1');
    expect(env.informationSource.payerId).toBe('PAYERX');
    expect(env.patient.internalPatientId).toBe('u1');
  });

  it('lifts 271-shaped gateway JSON', () => {
    const raw = lift271ToEligibilityRaw({
      eligibility271: { status: 'active', planName: 'Gold', effectiveDate: '2026-01-01' },
    });
    expect(raw.status).toBe('active');
    expect(raw.planName).toBe('Gold');
  });
});
