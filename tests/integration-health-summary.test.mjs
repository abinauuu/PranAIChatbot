import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getIntegrationHealthSummary } from '@/lib/integrationHealthSummary.js';

describe('getIntegrationHealthSummary', () => {
  beforeEach(() => {
    vi.stubEnv('INSURANCE_PROVIDER', '');
    vi.stubEnv('INSURANCE_ELIGIBILITY_URL', '');
    vi.stubEnv('PAYMENTS_MODE', '');
    vi.stubEnv('PAYMENTS_PSP', '');
    vi.stubEnv('RAZORPAY_KEY_ID', '');
    vi.stubEnv('RAZORPAY_KEY_SECRET', '');
    vi.stubEnv('STRIPE_SECRET_KEY', '');
    vi.stubEnv('EHR_HOSPITALS_JSON', '');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASS', '');
    vi.stubEnv('TWILIO_ACCOUNT_SID', '');
    vi.stubEnv('CRON_SECRET', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reports insurance not live as ready without URLs', () => {
    const s = getIntegrationHealthSummary();
    expect(s.insurance.modeLive).toBe(false);
    expect(s.insurance.ready).toBe(true);
  });

  it('insurance live without eligibility URL is not ready', () => {
    vi.stubEnv('INSURANCE_PROVIDER', 'live');
    const s = getIntegrationHealthSummary();
    expect(s.insurance.modeLive).toBe(true);
    expect(s.insurance.ready).toBe(false);
  });

  it('payments live razorpay requires keys', () => {
    vi.stubEnv('PAYMENTS_MODE', 'live');
    vi.stubEnv('PAYMENTS_PSP', 'razorpay');
    expect(getIntegrationHealthSummary().payments.ready).toBe(false);
    vi.stubEnv('RAZORPAY_KEY_ID', 'k');
    vi.stubEnv('RAZORPAY_KEY_SECRET', 's');
    expect(getIntegrationHealthSummary().payments.ready).toBe(true);
  });

  it('parses EHR hospital count', () => {
    vi.stubEnv(
      'EHR_HOSPITALS_JSON',
      JSON.stringify([
        { id: 'a', name: 'A', fhirBaseUrl: 'https://x/fhir', auth: { type: 'bearer', token: 't' } },
      ])
    );
    expect(getIntegrationHealthSummary().ehr.hospitalCount).toBe(1);
  });

  it('includes EHR webhook flags, client poll, and cache TTL shape', () => {
    vi.stubEnv('EHR_CACHE_WEBHOOK_SECRET', 'whsec');
    vi.stubEnv('NEXT_PUBLIC_EHR_SLOTS_POLL_MS', '60000');
    const s = getIntegrationHealthSummary();
    expect(s.ehr.cacheInvalidateWebhook).toBe(true);
    expect(s.ehr.slotsClientPollMs).toBe(60000);
    expect(s.ehr.cacheTtlMs).toBeDefined();
    expect(typeof s.ehr.cacheTtlMs.slotsMs).toBe('number');
  });
});
