/**
 * Simple in-memory rate limiter per key (e.g. IP). Not for multi-instance production without Redis.
 */
const buckets = new Map();

export function rateLimit(key, { windowMs = 60_000, max = 30 } = {}) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now - b.start > windowMs) {
    b = { start: now, count: 0 };
    buckets.set(key, b);
  }
  b.count += 1;
  if (b.count > max) {
    return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - b.start)) / 1000) };
  }
  return { ok: true };
}

export function clientKey(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim() || 'unknown';
  return request.headers.get('x-real-ip') || 'unknown';
}
