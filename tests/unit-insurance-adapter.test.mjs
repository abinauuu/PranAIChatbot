import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildInsuranceVerifyPayload, stripInsuranceGatewayMeta } from '../lib/insurance/clientPayload.js';

describe('insurance clientPayload', () => {
  it('strips gatewayCorrelationId', () => {
    const o = stripInsuranceGatewayMeta({ status: 'active', gatewayCorrelationId: 'x' });
    expect(o.gatewayCorrelationId).toBeUndefined();
    expect(o.status).toBe('active');
  });

  it('builds payload for partial coverage failure', () => {
    const p = buildInsuranceVerifyPayload(
      { status: 'active', memberId: 'm' },
      null,
      {
        coveragePartialFailure: { code: 'TIMEOUT', clientMessage: 'Timed out' },
      }
    );
    expect(p.coverage).toBeNull();
    expect(p.coverageCode).toBe('coverage_error');
    expect(p.coverageMessage).toBe('Timed out');
    expect(p.eligible).toBe(true);
  });
});

describe('insurance httpAdapter retries', () => {
  beforeEach(() => {
    process.env.INSURANCE_ELIGIBILITY_URL = 'https://example.test/elig';
    process.env.INSURANCE_HTTP_RETRIES = '2';
    process.env.INSURANCE_HTTP_TIMEOUT_MS = '30000';
    delete process.env.INSURANCE_API_KEY;
    delete process.env.INSURANCE_X12_ENVELOPE;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    delete process.env.INSURANCE_ELIGIBILITY_URL;
    delete process.env.INSURANCE_HTTP_RETRIES;
    delete process.env.INSURANCE_HTTP_TIMEOUT_MS;
  });

  it('retries on 503 then succeeds and reads correlation header', async () => {
    const st = vi.spyOn(global, 'setTimeout').mockImplementation((fn, _ms) => {
      if (typeof fn === 'function') queueMicrotask(fn);
      return 0;
    });
    let n = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        n += 1;
        if (n < 3) {
          return Promise.resolve({
            ok: false,
            status: 503,
            headers: new Headers(),
            text: () => Promise.resolve('{"error":"unavailable"}'),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'x-request-id': 'req-abc' }),
          text: () => Promise.resolve(JSON.stringify({ status: 'active', memberId: 'm1' })),
        });
      })
    );

    const { verifyEligibilityHttp } = await import('../lib/insurance/httpAdapter.js');
    const { json, correlationId } = await verifyEligibilityHttp({
      memberId: 'm1',
      payerId: 'p1',
      idempotencyKey: 'idem-1',
    });
    expect(json.status).toBe('active');
    expect(correlationId).toBe('req-abc');
    expect(fetch).toHaveBeenCalledTimes(3);
    const firstCall = fetch.mock.calls[0];
    expect(firstCall[1].headers['Idempotency-Key']).toBe('idem-1:elig');
    st.mockRestore();
  });

  it('does not retry on 400', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 400,
          headers: new Headers(),
          text: () => Promise.resolve('{"error":"bad"}'),
        })
      )
    );
    const { verifyEligibilityHttp } = await import('../lib/insurance/httpAdapter.js');
    const { INSURANCE_ERROR_CODES } = await import('../lib/insurance/errors.js');
    await expect(verifyEligibilityHttp({ memberId: 'm', payerId: 'p' })).rejects.toMatchObject({
      code: INSURANCE_ERROR_CODES.UPSTREAM,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
