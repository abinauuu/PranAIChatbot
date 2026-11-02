/**
 * Edge-safe verification for `doctor_session` cookie tokens.
 * Must match signing in `lib/doctorCookie.js` (HMAC-SHA256 over the base64url payload string).
 */

function base64UrlToBytes(b64url) {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const b64 = (b64url + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function bytesToBase64Url(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Matches Node: timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')) for base64url strings */
function timingSafeEqualUtf8Strings(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

/**
 * @param {string | undefined} value raw cookie value
 * @param {string} secret same as DOCTOR_COOKIE_SECRET / NEXTAUTH_SECRET used when signing
 * @returns {Promise<object | null>} payload `{ u, n, exp, t? }` or null
 */
export async function verifyDoctorCookieValueEdge(value, secret) {
  if (!value || typeof value !== 'string' || !secret) return null;
  const i = value.lastIndexOf('.');
  if (i <= 0) return null;
  const body = value.slice(0, i);
  const sig = value.slice(i + 1);
  const enc = new TextEncoder();
  let key;
  try {
    key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
  } catch {
    return null;
  }
  let sigBuf;
  try {
    sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  } catch {
    return null;
  }
  const expected = bytesToBase64Url(sigBuf);
  if (!timingSafeEqualUtf8Strings(expected, sig)) return null;
  try {
    const json = JSON.parse(new TextDecoder().decode(base64UrlToBytes(body)));
    if (json && json.u && json.exp && json.exp > Date.now()) return json;
  } catch {
    return null;
  }
  return null;
}
