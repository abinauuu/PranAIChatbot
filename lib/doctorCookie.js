import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';

const COOKIE_NAME = 'doctor_session';
const MAX_AGE = 60 * 60 * 8;

function secret() {
  return process.env.DOCTOR_COOKIE_SECRET || process.env.NEXTAUTH_SECRET || '';
}

export function signDoctorPayload(payload) {
  const s = secret();
  if (!s) return null;
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', s).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyDoctorCookieValue(value) {
  if (!value || typeof value !== 'string') return null;
  const s = secret();
  if (!s) return null;
  const i = value.lastIndexOf('.');
  if (i <= 0) return null;
  const body = value.slice(0, i);
  const sig = value.slice(i + 1);
  const expected = createHmac('sha256', s).update(body).digest('base64url');
  try {
    if (expected.length !== sig.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  } catch {
    return null;
  }
  try {
    const json = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (json && json.u && json.exp && json.exp > Date.now()) return json;
  } catch {
    return null;
  }
  return null;
}

export async function getVerifiedDoctor() {
  const jar = await cookies();
  const raw = jar.get(COOKIE_NAME)?.value;
  return verifyDoctorCookieValue(raw);
}

export async function setDoctorCookie(username, name, type = null) {
  const payload = { u: username, n: name, exp: Date.now() + MAX_AGE * 1000 };
  if (type) payload.t = type;
  const token = signDoctorPayload(payload);
  if (!token) return false;
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: MAX_AGE,
    path: '/',
  });
  return true;
}

export async function clearDoctorCookie() {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}
