/** Roadmap: multi-hospital support up to five concurrent FHIR endpoints ([README.md](README.md)). */
export const EHR_MAX_HOSPITALS = 5;

/** In-memory OAuth cache for client_credentials (per hospital id). Not shared across serverless instances. */
const clientCredentialsTokenCache = new Map();

function parseHospitalsConfig() {
  const raw = process.env.EHR_HOSPITALS_JSON;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((h) => ({
        id: String(h.id || '').trim(),
        name: String(h.name || '').trim(),
        /** Optional: used by scheduling agent to match "city" / region in natural language. */
        city: h.city != null ? String(h.city).trim() : '',
        /** Optional: state/region label for the same purpose. */
        region: h.region != null ? String(h.region).trim() : '',
        fhirBaseUrl: String(h.fhirBaseUrl || '').trim().replace(/\/+$/, ''),
        auth: h.auth || null,
        capabilities: h.capabilities && typeof h.capabilities === 'object' ? h.capabilities : undefined,
      }))
      .filter((h) => h.id && h.name && h.fhirBaseUrl);
  } catch {
    return [];
  }
}

export function getEhrHospitalConfigSummary() {
  const all = parseHospitalsConfig();
  const active = all.slice(0, EHR_MAX_HOSPITALS);
  return {
    totalInEnv: all.length,
    active: active.length,
    capped: all.length > EHR_MAX_HOSPITALS,
    maxSupported: EHR_MAX_HOSPITALS,
  };
}

export function getConfiguredHospitals() {
  const all = parseHospitalsConfig();
  return all.slice(0, EHR_MAX_HOSPITALS);
}

function requiredEnv(name, val) {
  if (!val) {
    const err = new Error(`${name} not configured`);
    err.code = 'CONFIG';
    throw err;
  }
  return val;
}

async function getAuthHeader(hospital) {
  const auth = hospital?.auth || null;
  if (!auth) return null;

  // Supported now: static bearer token; optional client-credentials token endpoint.
  if (auth.type === 'bearer') {
    const token = auth.token || auth.accessToken;
    if (!token) return null;
    return `Bearer ${token}`;
  }

  if (auth.type === 'client_credentials') {
    const hid = String(hospital?.id || '').trim() || '_default';
    const cached = clientCredentialsTokenCache.get(hid);
    const now = Date.now();
    if (cached?.token && cached.expiresAtMs > now + 60_000) {
      return `Bearer ${cached.token}`;
    }

    const tokenUrl = requiredEnv('EHR client_credentials tokenUrl', auth.tokenUrl);
    const clientId = requiredEnv('EHR client_credentials clientId', auth.clientId);
    const clientSecret = requiredEnv('EHR client_credentials clientSecret', auth.clientSecret);
    const scope = auth.scope || 'system/*.read';

    const body = new URLSearchParams();
    body.set('grant_type', 'client_credentials');
    body.set('client_id', clientId);
    body.set('client_secret', clientSecret);
    body.set('scope', scope);

    const res = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      cache: 'no-store',
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`Token request failed (${res.status}): ${text || res.statusText}`);
      err.code = 'AUTH';
      throw err;
    }
    const json = await res.json();
    if (!json?.access_token) {
      const err = new Error('Token response missing access_token');
      err.code = 'AUTH';
      throw err;
    }
    const ttlSec = Number(json.expires_in) || 3600;
    clientCredentialsTokenCache.set(hid, {
      token: json.access_token,
      expiresAtMs: now + Math.max(120, ttlSec - 60) * 1000,
    });
    return `Bearer ${json.access_token}`;
  }

  return null;
}

function mergeAbortSignals(a, b) {
  if (!a) return b;
  if (!b) return a;
  const c = new AbortController();
  const onAbort = () => c.abort();
  a.addEventListener('abort', onAbort, { once: true });
  b.addEventListener('abort', onAbort, { once: true });
  return c.signal;
}

function fhirTimeoutSignal(existing) {
  const ms = Number(process.env.FHIR_REQUEST_TIMEOUT_MS);
  if (!Number.isFinite(ms) || ms <= 0) return existing;
  try {
    const t = AbortSignal.timeout(ms);
    return mergeAbortSignals(existing, t);
  } catch {
    return existing;
  }
}

export async function fhirFetch(hospital, path, { signal } = {}) {
  const baseUrl = requiredEnv('FHIR base URL', hospital?.fhirBaseUrl);
  const url = `${baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;

  const headers = { Accept: 'application/fhir+json' };
  const authHeader = await getAuthHeader(hospital);
  if (authHeader) headers.Authorization = authHeader;

  const started = Date.now();
  const merged = fhirTimeoutSignal(signal);
  const res = await fetch(url, {
    method: 'GET',
    headers,
    signal: merged,
    cache: 'no-store',
  });

  const elapsed = Date.now() - started;
  if (elapsed > 8000) {
    console.warn('[fhir] slow GET', { path: path.slice(0, 80), ms: elapsed });
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`FHIR request failed (${res.status}): ${text || res.statusText}`);
    err.code = 'FHIR';
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fhirRequest(
  hospital,
  path,
  { method = 'GET', body = null, headers: extraHeaders = null, signal } = {}
) {
  const baseUrl = requiredEnv('FHIR base URL', hospital?.fhirBaseUrl);
  const url = `${baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;

  const headers = { Accept: 'application/fhir+json' };
  const authHeader = await getAuthHeader(hospital);
  if (authHeader) headers.Authorization = authHeader;
  if (body != null && !headers['Content-Type']) headers['Content-Type'] = 'application/fhir+json';
  if (extraHeaders && typeof extraHeaders === 'object') {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (v != null) headers[k] = String(v);
    }
  }

  const started = Date.now();
  const merged = fhirTimeoutSignal(signal);
  const res = await fetch(url, {
    method,
    headers,
    body:
      body == null || method === 'GET' || method === 'HEAD'
        ? undefined
        : typeof body === 'string'
          ? body
          : JSON.stringify(body),
    signal: merged,
    cache: 'no-store',
  });

  const elapsed = Date.now() - started;
  if (elapsed > 8000) {
    console.warn('[fhir] slow request', { method, path: path.slice(0, 80), ms: elapsed });
  }

  const etag = res.headers.get('etag');

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`FHIR request failed (${res.status}): ${text || res.statusText}`);
    err.code = 'FHIR';
    err.status = res.status;
    err.etag = etag;
    throw err;
  }

  if (res.status === 204) return { json: null, etag };
  const json = await res.json().catch(() => null);
  return { json, etag };
}

export function pickHospital(hospitalId) {
  const hospitals = getConfiguredHospitals();
  const id = String(hospitalId || '').trim();
  return hospitals.find((h) => h.id === id) || null;
}
