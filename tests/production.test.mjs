import { describe, it, expect, beforeAll } from 'vitest';
import { signDoctorPayload, verifyDoctorCookieValue } from '../lib/doctorCookie.js';

process.env.DOCTOR_COOKIE_SECRET = 'test-secret-key-for-vitest-only';

describe('doctor cookie', () => {
  it('signs and verifies', () => {
    const token = signDoctorPayload({ u: 'dr1', n: 'Dr', exp: Date.now() + 60_000 });
    expect(token).toBeTruthy();
    const v = verifyDoctorCookieValue(token);
    expect(v?.u).toBe('dr1');
  });
  it('rejects tampered', () => {
    const token = signDoctorPayload({ u: 'dr1', n: 'Dr', exp: Date.now() + 60_000 });
    const tampered = token.slice(0, -4) + 'xxxx';
    expect(verifyDoctorCookieValue(tampered)).toBeNull();
  });
});

describe('document crypto', () => {
  it('roundtrip', async () => {
    process.env.DOCUMENT_ENCRYPTION_KEY = 'sixteen-byte-key!!'; // 16 chars min
    const { encryptBuffer, decryptBuffer } = await import('../lib/documentCrypto.js');
    const plain = Buffer.from('lab report content');
    const enc = encryptBuffer(plain);
    const out = decryptBuffer(enc);
    expect(out.toString()).toBe('lab report content');
  });
});
