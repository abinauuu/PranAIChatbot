/**
 * Shared API hardening: body size limits, JSON parsing, chat payload shaping.
 * For multi-instance rate limiting, use Redis/Upstash — see lib/rateLimit.js.
 */

const DEFAULT_MAX_JSON_BYTES = Number(process.env.API_MAX_JSON_BYTES) || 512 * 1024;

/** Headers safe to add on JSON API responses (defense in depth; middleware also sets some). */
export const apiSecurityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};

/**
 * For endpoints that may return PHI or sensitive account data — no shared caching.
 * Aligns with common HIPAA “minimum necessary” / cache-control expectations for APIs.
 */
export const complianceApiHeaders = {
  ...apiSecurityHeaders,
  'Cache-Control': 'private, no-store, must-revalidate',
};

/**
 * Read and parse JSON with a max body size (413 if exceeded).
 * Consumes the request body — use instead of req.json().
 */
export async function parseJsonBody(req, maxBytes = DEFAULT_MAX_JSON_BYTES) {
  const cl = req.headers.get('content-length');
  if (cl && Number(cl) > maxBytes) {
    return {
      error: new Response(JSON.stringify({ error: 'Payload too large' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
      }),
    };
  }
  let raw;
  try {
    raw = await req.text();
  } catch {
    return {
      error: new Response(JSON.stringify({ error: 'Invalid body' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
      }),
    };
  }
  if (raw.length > maxBytes) {
    return {
      error: new Response(JSON.stringify({ error: 'Payload too large' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
      }),
    };
  }
  try {
    return { data: JSON.parse(raw || '{}') };
  } catch {
    return {
      error: new Response(JSON.stringify({ error: 'Invalid JSON' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
      }),
    };
  }
}

const MAX_CHAT_MESSAGES = 120;
const MAX_PARTS_PER_MESSAGE = 32;
const MAX_TEXT_PART_CHARS = 16_000;

/**
 * Reduces abuse: caps message count, strips non-text parts, truncates huge strings.
 * Returns UI-message-shaped objects safe to pass to the model pipeline.
 */
export function sanitizeChatUiMessages(messages) {
  if (!Array.isArray(messages)) {
    return { error: 'messages must be an array' };
  }
  const slice = messages.slice(-MAX_CHAT_MESSAGES);
  const out = [];
  for (const m of slice) {
    if (!m || typeof m !== 'object') continue;
    const role = m.role === 'user' || m.role === 'assistant' || m.role === 'system' ? m.role : null;
    if (!role) continue;
    const partsIn = Array.isArray(m.parts) ? m.parts : [];
    const parts = [];
    for (const p of partsIn.slice(0, MAX_PARTS_PER_MESSAGE)) {
      if (!p || typeof p !== 'object') continue;
      if (p.type !== 'text') continue;
      const text = typeof p.text === 'string' ? p.text.slice(0, MAX_TEXT_PART_CHARS) : '';
      parts.push({ type: 'text', text });
    }
    if (parts.length === 0) continue;
    out.push({ id: typeof m.id === 'string' ? m.id.slice(0, 128) : undefined, role, parts });
  }
  if (out.length === 0) {
    return { error: 'No valid messages' };
  }
  return { messages: out };
}

/**
 * Optional origin allowlist for browser POSTs (reduces cross-site abuse of public AI routes).
 * Set ALLOWED_API_ORIGINS=https://yourapp.vercel.app,http://localhost:3000
 * Enforced when NODE_ENV=production OR ENFORCE_API_ORIGIN=true (so local dev stays easy).
 */
export function assertAllowedApiOrigin(req) {
  const raw = process.env.ALLOWED_API_ORIGINS?.trim();
  if (!raw) return null;

  const enforce =
    process.env.NODE_ENV === 'production' || process.env.ENFORCE_API_ORIGIN === 'true';
  if (!enforce) return null;

  const allowed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return null;

  const origin = req.headers.get('origin') || '';
  const referer = req.headers.get('referer') || '';
  let candidate = origin;
  if (!candidate && referer) {
    try {
      candidate = new URL(referer).origin;
    } catch {
      candidate = '';
    }
  }

  if (!candidate) {
    return new Response(JSON.stringify({ error: 'Origin required' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
    });
  }

  const ok = allowed.some((a) => {
    if (a === '*') return true;
    const base = a.replace(/\/$/, '');
    return candidate === base || candidate === a;
  });

  if (!ok) {
    return new Response(JSON.stringify({ error: 'Forbidden origin' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
    });
  }
  return null;
}

/** Limit size of optional patientContext from the client (defense in depth). */
export function sanitizePatientContext(pc) {
  if (!pc || typeof pc !== 'object' || Array.isArray(pc)) return null;
  const out = {};
  if (Array.isArray(pc.chronicConditions)) {
    out.chronicConditions = pc.chronicConditions
      .slice(0, 40)
      .map((x) => String(x).slice(0, 120));
  }
  if (Array.isArray(pc.surgeries)) {
    out.surgeries = pc.surgeries.slice(0, 25).map((s) => {
      if (typeof s === 'string') return s.slice(0, 200);
      if (s && typeof s === 'object') {
        return `${String(s.name || '').slice(0, 120)} (${String(s.type || '').slice(0, 80)})`.trim();
      }
      return String(s).slice(0, 200);
    });
  }
  if (typeof pc.surgeryContext === 'string' && pc.surgeryContext.trim()) {
    out.surgeryContext = pc.surgeryContext.slice(0, 6000);
  }
  if (typeof pc.careWorkflowsSummary === 'string' && pc.careWorkflowsSummary.trim()) {
    out.careWorkflowsSummary = pc.careWorkflowsSummary.slice(0, 4000);
  }
  return Object.keys(out).length ? out : null;
}
