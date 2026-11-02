import { beforeEach, describe, expect, it } from 'vitest';
import { signDoctorPayload, verifyDoctorCookieValue } from '@/lib/doctorCookie';

describe('doctorCookie signing and verification', () => {
  beforeEach(() => {
    process.env.DOCTOR_COOKIE_SECRET = 'cookie-secret-for-tests';
  });

  it('returns null for non-string input', () => {
    expect(verifyDoctorCookieValue(null)).toBeNull();
  });

  it('returns null for missing dot separator', () => {
    expect(verifyDoctorCookieValue('abcd')).toBeNull();
  });

  it('returns null when secret missing', () => {
    delete process.env.DOCTOR_COOKIE_SECRET;
    delete process.env.NEXTAUTH_SECRET;
    const t = signDoctorPayload({ u: 'dr1', n: 'Dr 1', exp: Date.now() + 10000 });
    expect(t).toBeNull();
    expect(verifyDoctorCookieValue('x.y')).toBeNull();
  });

  it('verifies valid signed payload', () => {
    const payload = { u: 'dr1', n: 'Dr One', exp: Date.now() + 60_000 };
    const token = signDoctorPayload(payload);
    expect(verifyDoctorCookieValue(token)).toMatchObject({ u: 'dr1', n: 'Dr One' });
  });

  it('rejects tampered token body', () => {
    const payload = { u: 'dr1', n: 'Dr One', exp: Date.now() + 60_000 };
    const token = signDoctorPayload(payload);
    const [body, sig] = token.split('.');
    const badBody = `${body}x`;
    expect(verifyDoctorCookieValue(`${badBody}.${sig}`)).toBeNull();
  });

  it('rejects tampered signature', () => {
    const payload = { u: 'dr1', n: 'Dr One', exp: Date.now() + 60_000 };
    const token = signDoctorPayload(payload);
    const [body] = token.split('.');
    expect(verifyDoctorCookieValue(`${body}.bad-signature`)).toBeNull();
  });

  it('rejects malformed base64 payload', () => {
    expect(verifyDoctorCookieValue('@@@.sig')).toBeNull();
  });

  it('rejects payload without username', () => {
    const token = signDoctorPayload({ n: 'Dr', exp: Date.now() + 60_000 });
    expect(verifyDoctorCookieValue(token)).toBeNull();
  });

  it('rejects payload without exp', () => {
    const token = signDoctorPayload({ u: 'dr1', n: 'Dr' });
    expect(verifyDoctorCookieValue(token)).toBeNull();
  });

  it('rejects expired payload', () => {
    const token = signDoctorPayload({ u: 'dr1', n: 'Dr', exp: Date.now() - 1 });
    expect(verifyDoctorCookieValue(token)).toBeNull();
  });

  it('accepts very near-future payload', () => {
    const token = signDoctorPayload({ u: 'dr1', n: 'Dr', exp: Date.now() + 5_000 });
    expect(verifyDoctorCookieValue(token)?.u).toBe('dr1');
  });

  it('falls back to NEXTAUTH_SECRET when DOCTOR_COOKIE_SECRET unset', () => {
    delete process.env.DOCTOR_COOKIE_SECRET;
    process.env.NEXTAUTH_SECRET = 'nextauth-secret';
    const token = signDoctorPayload({ u: 'dr2', n: 'Dr Two', exp: Date.now() + 60_000 });
    expect(verifyDoctorCookieValue(token)?.u).toBe('dr2');
  });
});
