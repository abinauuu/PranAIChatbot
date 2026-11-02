import { describe, it, expect, vi, beforeEach } from 'vitest';

process.env.DOCTOR_COOKIE_SECRET = 'test-secret-key-for-vitest-only';

describe('doctor cookie unit checks', () => {
  it('rejects expired token', async () => {
    const { signDoctorPayload, verifyDoctorCookieValue } = await import('../lib/doctorCookie.js');
    const token = signDoctorPayload({ u: 'dr-expired', n: 'Dr Expired', exp: Date.now() - 1000 });
    expect(verifyDoctorCookieValue(token)).toBeNull();
  });
});

describe('document crypto unit checks', () => {
  it('fails decryption with wrong key', async () => {
    process.env.DOCUMENT_ENCRYPTION_KEY = 'correct-key-for-tests';
    const cryptoMod = await import('../lib/documentCrypto.js');
    const plain = Buffer.from('sensitive payload');
    const enc = cryptoMod.encryptBuffer(plain);

    process.env.DOCUMENT_ENCRYPTION_KEY = 'wrong-key-for-tests';
    await expect(async () => cryptoMod.decryptBuffer(enc)).rejects.toThrow();
  });
});

vi.mock('@/lib/db', () => ({ readDB: vi.fn() }));

describe('doctor patient access relationship checks', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('allows access when doctor appears on appointment', async () => {
    const { readDB } = await import('@/lib/db');
    readDB
      .mockResolvedValueOnce([{ patientId: 'p1', doctorName: 'Dr Asha' }])
      .mockResolvedValueOnce([]);

    const { doctorCanAccessPatient } = await import('@/lib/doctorPatientAccess.js');
    const ok = await doctorCanAccessPatient('p1', { n: 'Asha', u: 'drasha' });
    expect(ok).toBe(true);
  });

  it('denies access when no relationship exists', async () => {
    const { readDB } = await import('@/lib/db');
    readDB
      .mockResolvedValueOnce([{ patientId: 'p2', doctorName: 'Dr Other' }])
      .mockResolvedValueOnce([]);

    const { doctorCanAccessPatient } = await import('@/lib/doctorPatientAccess.js');
    const ok = await doctorCanAccessPatient('p1', { n: 'Asha', u: 'drasha' });
    expect(ok).toBe(false);
  });
});

describe('FHIR client request behavior', () => {
  it('builds URL and adds bearer auth', async () => {
    process.env.EHR_HOSPITALS_JSON = JSON.stringify([
      {
        id: 'h1',
        name: 'Hospital One',
        fhirBaseUrl: 'https://ehr.example.com/fhir',
        auth: { type: 'bearer', token: 'abc123' },
      },
    ]);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'W/"1"' },
      json: async () => ({ resourceType: 'Bundle' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { pickHospital, fhirRequest } = await import('@/lib/ehr/fhirClient.js');
    const hospital = pickHospital('h1');
    const out = await fhirRequest(hospital, '/Appointment?_count=1');

    expect(out.json?.resourceType).toBe('Bundle');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://ehr.example.com/fhir/Appointment?_count=1');
    expect(opts.headers.Authorization).toBe('Bearer abc123');
  });
});

