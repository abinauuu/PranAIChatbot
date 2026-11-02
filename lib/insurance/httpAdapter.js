/**
 * Live eligibility/coverage: POST JSON to your payer middleware.
 * Env: INSURANCE_ELIGIBILITY_URL, INSURANCE_COVERAGE_URL, INSURANCE_API_KEY (Bearer), INSURANCE_HTTP_TIMEOUT_MS,
 * INSURANCE_HTTP_RETRIES (extra attempts after the first, 0–5, default 2) for timeout/network/429/502/503.
 * Optional: INSURANCE_X12_ENVELOPE=1 attaches semantic 270/271 JSON under `x12` for EDI gateways.
 * Forward Idempotency-Key from the API route as a header so the gateway can dedupe.
 */

import { InsuranceError, INSURANCE_ERROR_CODES } from '@/lib/insurance/errors';
import { buildEligibility270Envelope } from '@/lib/insurance/x12Envelope';

function timeoutMs() {
  const n = parseInt(process.env.INSURANCE_HTTP_TIMEOUT_MS || '20000', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 20000, 1000), 120000);
}

function retryCount() {
  const n = parseInt(process.env.INSURANCE_HTTP_RETRIES ?? '2', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 2, 0), 5);
}

function jitteredDelay(attempt) {
  const base = Math.min(1000 * 2 ** attempt, 8000);
  return base + Math.floor(Math.random() * 400);
}

/**
 * @param {unknown} e
 */
function isRetryableInsuranceError(e) {
  if (!(e instanceof InsuranceError)) return false;
  if (e.code === INSURANCE_ERROR_CODES.TIMEOUT || e.code === INSURANCE_ERROR_CODES.NETWORK) return true;
  if (e.code === INSURANCE_ERROR_CODES.UPSTREAM) {
    const s = e.upstreamStatus;
    return s === 429 || s === 502 || s === 503;
  }
  return false;
}

/**
 * @param {Record<string, unknown>} json
 * @param {Headers} headers
 */
function extractCorrelation(json, headers) {
  const h =
    headers && typeof headers.get === 'function'
      ? headers.get('x-request-id') ||
        headers.get('X-Request-Id') ||
        headers.get('x-correlation-id') ||
        headers.get('X-Correlation-Id')
      : null;
  if (h?.trim()) return h.trim();
  if (json && typeof json === 'object') {
    const j = /** @type {Record<string, unknown>} */ (json);
    for (const k of ['correlationId', 'requestId', 'traceId', 'transactionId']) {
      const v = j[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
  }
  return null;
}

/**
 * @param {string} url
 * @param {Record<string, unknown>} body
 * @param {{ idempotencyKey?: string|null, idempotencyScope?: string }} [opts]
 * @returns {Promise<{ json: Record<string, unknown>, correlationId: string|null }>}
 */
async function postJsonOnce(url, body, opts = {}) {
  const key = process.env.INSURANCE_API_KEY?.trim();
  const idem = opts.idempotencyKey?.trim();
  const scope = opts.idempotencyScope || 'req';
  const headers = {
    'Content-Type': 'application/json',
    ...(key ? { Authorization: `Bearer ${key}` } : {}),
    ...(idem ? { 'Idempotency-Key': scope ? `${idem}:${scope}` : idem } : {}),
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs()),
    });
  } catch (e) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') {
      throw new InsuranceError('Insurance gateway request timed out', INSURANCE_ERROR_CODES.TIMEOUT, {
        cause: e,
      });
    }
    throw new InsuranceError(e?.message || 'Insurance network error', INSURANCE_ERROR_CODES.NETWORK, {
      cause: e,
    });
  }

  const text = await res.text();
  let json = {};
  if (text) {
    try {
      json = JSON.parse(text);
    } catch (cause) {
      throw new InsuranceError('Invalid JSON from insurance gateway', INSURANCE_ERROR_CODES.PARSE, {
        cause,
      });
    }
  }

  const correlationId = extractCorrelation(json, res.headers);

  if (!res.ok) {
    const msg =
      (typeof json.error === 'string' && json.error) ||
      (typeof json.message === 'string' && json.message) ||
      `Eligibility HTTP ${res.status}`;
    throw new InsuranceError(msg, INSURANCE_ERROR_CODES.UPSTREAM, { upstreamStatus: res.status });
  }

  return { json, correlationId };
}

/**
 * @param {string} url
 * @param {Record<string, unknown>} body
 * @param {{ idempotencyKey?: string|null, idempotencyScope?: string }} [opts]
 */
async function postJson(url, body, opts = {}) {
  const maxExtra = retryCount();
  let lastError;
  for (let attempt = 0; attempt <= maxExtra + 1; attempt++) {
    try {
      return await postJsonOnce(url, body, opts);
    } catch (e) {
      lastError = e;
      if (attempt >= maxExtra || !isRetryableInsuranceError(e)) throw e;
      await new Promise((r) => setTimeout(r, jitteredDelay(attempt)));
    }
  }
  throw lastError;
}

export async function verifyEligibilityHttp(
  { patientId, memberId, payerId, dateOfService, groupNumber, idempotencyKey } = {}
) {
  const url = process.env.INSURANCE_ELIGIBILITY_URL?.trim();
  if (!url) {
    throw new InsuranceError(
      'INSURANCE_ELIGIBILITY_URL not set for live insurance',
      INSURANCE_ERROR_CODES.CONFIG
    );
  }

  const dos = dateOfService || new Date().toISOString().slice(0, 10);
  const body = {
    patientId,
    memberId,
    payerId,
    dateOfService: dos,
    groupNumber: groupNumber || undefined,
  };
  if (process.env.INSURANCE_X12_ENVELOPE === '1') {
    body.x12 = {
      eligibility270: buildEligibility270Envelope({
        memberId,
        payerId,
        patientId,
        dateOfService: dos,
        groupNumber,
      }),
    };
  }

  const { json, correlationId } = await postJson(url, body, {
    idempotencyKey,
    idempotencyScope: 'elig',
  });
  return { json, correlationId };
}

export async function estimateCoverageHttp(
  { procedureCode, placeOfService, memberId, idempotencyKey } = {}
) {
  const url = process.env.INSURANCE_COVERAGE_URL?.trim();
  if (!url) {
    throw new InsuranceError(
      'INSURANCE_COVERAGE_URL not set for live coverage',
      INSURANCE_ERROR_CODES.CONFIG
    );
  }

  const body = { procedureCode, placeOfService, memberId };
  if (process.env.INSURANCE_X12_ENVELOPE === '1') {
    body.x12 = {
      coverage271: {
        transactionSetId: '271',
        transactionPurpose: 'ELIGIBILITY_RESPONSE',
        memberId,
        procedureCode: procedureCode || null,
        placeOfService: placeOfService || null,
      },
    };
  }

  const { json, correlationId } = await postJson(url, body, {
    idempotencyKey,
    idempotencyScope: 'cov',
  });
  return { json, correlationId };
}
