import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { normalizeEligibility, normalizeCoverage } from '@/lib/insurance/normalize.js';
import { validateEligibilityInput } from '@/lib/insurance/validate.js';
import { InsuranceError, INSURANCE_ERROR_CODES } from '@/lib/insurance/errors.js';
import { insuranceErrorHttpStatus, clientSafeInsuranceMessage } from '@/lib/insurance/httpStatus.js';
import { buildInsuranceVerifyPayload } from '@/lib/insurance/clientPayload.js';

describe('insurance normalize', () => {
  it('normalizes active from string status', () => {
    const n = normalizeEligibility({ status: 'active', planName: 'PPO' }, {
      mock: true,
      memberId: 'm1',
      payerId: 'p1',
    });
    expect(n.status).toBe('active');
    expect(n.planName).toBe('PPO');
    expect(n.normalized).toBe(true);
  });

  it('normalizes inactive from active boolean', () => {
    const n = normalizeEligibility({ active: false }, {
      mock: false,
      memberId: 'm',
      payerId: 'p',
    });
    expect(n.status).toBe('inactive');
  });

  it('marks unconfigured coverage', () => {
    const c = normalizeCoverage(null, {
      mock: false,
      unconfigured: true,
      memberId: 'x',
    });
    expect(c.unconfigured).toBe(true);
    expect(c.code).toBe('coverage_unconfigured');
    expect(c.priorAuthRequired).toBeNull();
  });
});

describe('insurance validate', () => {
  it('requires memberId and payerId', () => {
    expect(() => validateEligibilityInput({})).toThrow(InsuranceError);
    expect(() => validateEligibilityInput({ memberId: 'a' })).toThrow(
      expect.objectContaining({ code: INSURANCE_ERROR_CODES.VALIDATION })
    );
    expect(validateEligibilityInput({ memberId: ' a ', payerId: ' b ' })).toEqual({
      memberId: 'a',
      payerId: 'b',
    });
  });
});

describe('insurance httpStatus', () => {
  it('maps codes to HTTP status', () => {
    expect(insuranceErrorHttpStatus(INSURANCE_ERROR_CODES.VALIDATION)).toBe(400);
    expect(insuranceErrorHttpStatus(INSURANCE_ERROR_CODES.TIMEOUT)).toBe(504);
    expect(insuranceErrorHttpStatus(INSURANCE_ERROR_CODES.UPSTREAM)).toBe(502);
  });

  it('returns safe client messages in production', () => {
    expect(clientSafeInsuranceMessage(INSURANCE_ERROR_CODES.NETWORK, true)).toContain('Unable to reach');
    expect(clientSafeInsuranceMessage(INSURANCE_ERROR_CODES.NETWORK, false)).toBeNull();
  });
});

describe('insurance clientPayload', () => {
  it('sets coverageCode when coverage unconfigured', () => {
    const elig = { status: 'active', mock: true, memberId: '1', payerId: 'x' };
    const cov = normalizeCoverage(null, {
      mock: false,
      unconfigured: true,
      memberId: '1',
    });
    const p = buildInsuranceVerifyPayload(elig, cov);
    expect(p.coverage).toBeNull();
    expect(p.coverageCode).toBe('coverage_unconfigured');
    expect(p.eligible).toBe(true);
  });
});

describe('insurance httpAdapter', () => {
  const fetchMock = vi.fn();
  const prev = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    Object.assign(process.env, prev);
    process.env.INSURANCE_ELIGIBILITY_URL = 'https://gateway.test/eligibility';
    process.env.INSURANCE_COVERAGE_URL = 'https://gateway.test/coverage';
    process.env.INSURANCE_HTTP_TIMEOUT_MS = '30000';
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    process.env = { ...prev };
    vi.unstubAllGlobals();
  });

  it('returns parsed JSON on 200', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ status: 'active', planName: 'HMO' }),
    });
    const { verifyEligibilityHttp } = await import('@/lib/insurance/httpAdapter.js');
    const out = await verifyEligibilityHttp({
      patientId: 'u1',
      memberId: 'm1',
      payerId: 'p1',
    });
    expect(out.json.status).toBe('active');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('throws PARSE on invalid JSON body', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => 'not-json',
    });
    const { verifyEligibilityHttp } = await import('@/lib/insurance/httpAdapter.js');
    await expect(
      verifyEligibilityHttp({ patientId: 'u', memberId: 'm', payerId: 'p' })
    ).rejects.toMatchObject({ code: INSURANCE_ERROR_CODES.PARSE });
  });

  it('throws UPSTREAM on HTTP error', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => JSON.stringify({ message: 'bad gateway' }),
    });
    const { verifyEligibilityHttp } = await import('@/lib/insurance/httpAdapter.js');
    await expect(
      verifyEligibilityHttp({ patientId: 'u', memberId: 'm', payerId: 'p' })
    ).rejects.toMatchObject({ code: INSURANCE_ERROR_CODES.UPSTREAM });
  });

  it('throws TIMEOUT on AbortError', async () => {
    const err = new Error('The operation was aborted');
    err.name = 'TimeoutError';
    fetchMock.mockRejectedValue(err);
    const { verifyEligibilityHttp } = await import('@/lib/insurance/httpAdapter.js');
    await expect(
      verifyEligibilityHttp({ patientId: 'u', memberId: 'm', payerId: 'p' })
    ).rejects.toMatchObject({ code: INSURANCE_ERROR_CODES.TIMEOUT });
  });

  it('throws CONFIG when eligibility URL missing', async () => {
    delete process.env.INSURANCE_ELIGIBILITY_URL;
    const { verifyEligibilityHttp } = await import('@/lib/insurance/httpAdapter.js');
    await expect(
      verifyEligibilityHttp({ patientId: 'u', memberId: 'm', payerId: 'p' })
    ).rejects.toMatchObject({ code: INSURANCE_ERROR_CODES.CONFIG });
  });
});

describe('insurance engine mock', () => {
  const prev = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...prev, INSURANCE_PROVIDER: 'mock' };
  });

  afterEach(() => {
    process.env = { ...prev };
  });

  it('verifyEligibility returns normalized active mock', async () => {
    const { verifyEligibility } = await import('@/lib/insurance/engine.js');
    const e = await verifyEligibility({
      patientId: 'u1',
      memberId: 'mem',
      payerId: 'star-health',
    });
    expect(e.status).toBe('active');
    expect(e.mock).toBe(true);
    expect(e.normalized).toBe(true);
  });

  it('estimateCoverage returns unconfigured when live without coverage URL and no embedded gateway JSON', async () => {
    process.env.INSURANCE_PROVIDER = 'live';
    process.env.INSURANCE_ELIGIBILITY_URL = 'https://gw/e';
    delete process.env.INSURANCE_COVERAGE_URL;
    const { estimateCoverage } = await import('@/lib/insurance/engine.js');
    const c = await estimateCoverage({ memberId: 'm', eligibilityGatewayJson: null });
    expect(c.unconfigured).toBe(true);
    expect(c.code).toBe('coverage_unconfigured');
  });

  it('estimateCoverage derives from eligibility gateway JSON when coverage URL unset', async () => {
    process.env.INSURANCE_PROVIDER = 'live';
    process.env.INSURANCE_ELIGIBILITY_URL = 'https://gw/e';
    delete process.env.INSURANCE_COVERAGE_URL;
    const { estimateCoverage } = await import('@/lib/insurance/engine.js');
    const gatewayJson = {
      status: 'active',
      benefits: { copay: 30, inNetwork: true, estimatedPatientPay: 50 },
    };
    const c = await estimateCoverage({
      memberId: 'm',
      eligibilityGatewayJson: gatewayJson,
    });
    expect(c.unconfigured).toBe(false);
    expect(c.source).toBe('eligibility_response');
    expect(c.copay).toBe(30);
    expect(c.inNetwork).toBe(true);
  });
});
