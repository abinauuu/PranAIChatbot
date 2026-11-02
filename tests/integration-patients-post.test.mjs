import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockFindUnique = vi.fn();
const mockCreate = vi.fn();

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: (...a) => mockFindUnique(...a),
      create: (...a) => mockCreate(...a),
    },
  },
}));

vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn(() => Promise.resolve('hashedpw')),
  },
}));

vi.mock('@/lib/auditLog', () => ({
  auditFingerprint: vi.fn((s) => (s ? `fp:${String(s).length}` : null)),
  logComplianceEvent: vi.fn(),
}));

vi.mock('@/lib/consentAuditWrite', () => ({
  writeConsentAuditEntries: vi.fn(() => Promise.resolve()),
}));

describe('POST /api/patients', () => {
  beforeEach(() => {
    vi.resetModules();
    mockFindUnique.mockReset();
    mockCreate.mockReset();
    delete process.env.TERMS_VERSION;
    delete process.env.NEXT_PUBLIC_TERMS_VERSION;
  });

  function consentPayload(name = 'Jane Doe') {
    return {
      accepted: true,
      treatmentAccepted: true,
      recordsUseAccepted: true,
      signedBy: name,
      version: '1.0',
      timestamp: '2026-03-30T12:00:00.000Z',
    };
  }

  it('returns 400 when consent is missing for a new user', async () => {
    mockFindUnique.mockResolvedValue(null);
    const { POST } = await import('@/app/api/patients/route.js');
    const res = await POST(
      new Request('http://localhost/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Doe',
          mobile: '5550001',
          password: 'secret12',
        }),
      })
    );
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.error).toMatch(/consent/i);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('returns 400 when consent version does not match required terms', async () => {
    process.env.TERMS_VERSION = '2.0';
    mockFindUnique.mockResolvedValue(null);
    const { POST } = await import('@/app/api/patients/route.js');
    const res = await POST(
      new Request('http://localhost/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Doe',
          mobile: '5550002',
          password: 'secret12',
          consent: consentPayload(),
        }),
      })
    );
    expect(res.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('creates a new patient when consent is valid', async () => {
    mockFindUnique.mockResolvedValue(null);
    mockCreate.mockResolvedValue({
      id: 'user-1',
      name: 'Jane Doe',
      mobile: '5550003',
      password: 'hashedpw',
      email: null,
      age: null,
      preferences: {
        consent: {
          onboardingConsentVersion: '1.0',
          onboardingConsentedAt: '2026-03-30T12:00:00.000Z',
          termsAcceptedAt: '2026-03-30T12:00:00.000Z',
          onboardingSignedName: 'Jane Doe',
        },
      },
      medicalHistory: { chronicConditions: [], allergies: [], surgeries: [] },
    });

    const { POST } = await import('@/app/api/patients/route.js');
    const res = await POST(
      new Request('http://localhost/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Doe',
          mobile: '5550003',
          password: 'secret12',
          medicalHistory: { chronicConditions: [], allergies: [], surgeries: [] },
          consent: consentPayload(),
        }),
      })
    );

    expect(res.status).toBe(201);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    const arg = mockCreate.mock.calls[0][0];
    expect(arg.data.preferences.consent.onboardingSignedName).toBe('Jane Doe');
    expect(arg.data.preferences.consent.onboardingConsentVersion).toBe('1.0');

    const body = await res.json();
    expect(body.id).toBe('user-1');
    expect(body.password).toBeUndefined();
  });

  it('returns 409 when mobile is already registered', async () => {
    mockFindUnique.mockResolvedValue({
      id: 'existing',
      name: 'Old',
      mobile: '5550004',
      password: 'x',
      preferences: null,
    });

    const { POST } = await import('@/app/api/patients/route.js');
    const res = await POST(
      new Request('http://localhost/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ignored',
          mobile: '5550004',
          password: 'secret12',
        }),
      })
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toMatch(/mobile number already exists/i);
    expect(body.id).toBeUndefined();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('returns 409 when email is already registered', async () => {
    mockFindUnique.mockImplementation(async (args) => {
      if (args.where.mobile === '5550099') return null;
      if (args.where.email === 'taken@example.com') {
        return { id: 'other', email: 'taken@example.com', mobile: '111' };
      }
      return null;
    });

    const { POST } = await import('@/app/api/patients/route.js');
    const res = await POST(
      new Request('http://localhost/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Doe',
          mobile: '5550099',
          email: 'taken@example.com',
          password: 'secret12',
          medicalHistory: { chronicConditions: [], allergies: [], surgeries: [] },
          consent: consentPayload(),
        }),
      })
    );

    expect(res.status).toBe(409);
    const j = await res.json();
    expect(j.error).toMatch(/email address already exists/i);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('returns 409 on Prisma unique violation for mobile (race)', async () => {
    mockFindUnique.mockResolvedValue(null);
    mockCreate.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), {
        code: 'P2002',
        meta: { target: ['mobile'] },
      })
    );

    const { POST } = await import('@/app/api/patients/route.js');
    const res = await POST(
      new Request('http://localhost/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Doe',
          mobile: '5550008',
          password: 'secret12',
          medicalHistory: { chronicConditions: [], allergies: [], surgeries: [] },
          consent: consentPayload(),
        }),
      })
    );

    expect(res.status).toBe(409);
    const j = await res.json();
    expect(j.error).toMatch(/mobile number already exists/i);
  });

  it('returns 409 on Prisma unique violation for email', async () => {
    mockFindUnique.mockResolvedValue(null);
    mockCreate.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), {
        code: 'P2002',
        meta: { target: ['email'] },
      })
    );

    const { POST } = await import('@/app/api/patients/route.js');
    const res = await POST(
      new Request('http://localhost/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Doe',
          mobile: '5550010',
          email: 'new@example.com',
          password: 'secret12',
          medicalHistory: { chronicConditions: [], allergies: [], surgeries: [] },
          consent: consentPayload(),
        }),
      })
    );

    expect(res.status).toBe(409);
    const j = await res.json();
    expect(j.error).toMatch(/email address already exists/i);
  });
});
