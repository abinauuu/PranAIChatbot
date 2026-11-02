import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('termsConsent', () => {
  const prev = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...prev };
    delete process.env.TERMS_VERSION;
    delete process.env.NEXT_PUBLIC_TERMS_VERSION;
  });

  afterEach(() => {
    process.env = { ...prev };
  });

  it('defaults required version to 1.0', async () => {
    const { getRequiredTermsVersion, patientMeetsTermsConsent, DEFAULT_TERMS_VERSION } = await import(
      '@/lib/termsConsent.js'
    );
    expect(DEFAULT_TERMS_VERSION).toBe('1.0');
    expect(getRequiredTermsVersion()).toBe('1.0');
    expect(patientMeetsTermsConsent(null)).toBe(false);
    expect(patientMeetsTermsConsent({})).toBe(false);
  });

  it('patientMeetsTermsConsent requires matching version and onboardingConsentedAt', async () => {
    process.env.TERMS_VERSION = '1.0';
    const { patientMeetsTermsConsent } = await import('@/lib/termsConsent.js');
    expect(
      patientMeetsTermsConsent({
        consent: {
          onboardingConsentedAt: '2026-01-01T00:00:00.000Z',
          onboardingConsentVersion: '1.0',
        },
      })
    ).toBe(true);
    expect(
      patientMeetsTermsConsent({
        consent: {
          onboardingConsentedAt: '2026-01-01T00:00:00.000Z',
          onboardingConsentVersion: '0.9',
        },
      })
    ).toBe(false);
    expect(
      patientMeetsTermsConsent({
        consent: {
          onboardingConsentVersion: '1.0',
        },
      })
    ).toBe(false);
  });

  it('uses TERMS_VERSION env when set', async () => {
    process.env.TERMS_VERSION = '2.1';
    const { getRequiredTermsVersion, patientMeetsTermsConsent } = await import('@/lib/termsConsent.js');
    expect(getRequiredTermsVersion()).toBe('2.1');
    expect(
      patientMeetsTermsConsent({
        consent: {
          onboardingConsentedAt: '2026-01-01T00:00:00.000Z',
          onboardingConsentVersion: '2.1',
        },
      })
    ).toBe(true);
  });
});
