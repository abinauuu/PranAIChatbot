import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockFindUnique = vi.fn();
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: (...a) => mockFindUnique(...a),
    },
  },
}));

const readDBMock = vi.fn();
const writeDBMock = vi.fn();
vi.mock('@/lib/db', () => ({
  readDB: (...a) => readDBMock(...a),
  writeDB: (...a) => writeDBMock(...a),
}));

vi.mock('@/lib/patientRouteAuth', () => ({
  guardReadPatientData: vi.fn(() => Promise.resolve({})),
}));

const canAccessPatientMock = vi.fn();
vi.mock('@/lib/apiAuth', () => ({
  canAccessPatient: (...a) => canAccessPatientMock(...a),
}));

describe('GET /api/vaccinations', () => {
  beforeEach(() => {
    vi.resetModules();
    mockFindUnique.mockReset();
    readDBMock.mockReset();
    writeDBMock.mockReset();
    canAccessPatientMock.mockReset();
    canAccessPatientMock.mockResolvedValue({ ok: true, asDoctor: false });
    writeDBMock.mockResolvedValue(undefined);
  });

  it('returns 400 without patientId', async () => {
    const { GET } = await import('@/app/api/vaccinations/route.js');
    const res = await GET(new Request('http://localhost/api/vaccinations'));
    expect(res.status).toBe(400);
  });

  it('seeds records and uses Prisma user for age when present', async () => {
    mockFindUnique.mockResolvedValue({
      age: '0',
      createdAt: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString(),
      preferences: null,
    });
    readDBMock.mockImplementation((file) => {
      if (file === 'vaccinations.json') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    const { GET } = await import('@/app/api/vaccinations/route.js');
    const res = await GET(
      new Request('http://localhost/api/vaccinations?patientId=user-1')
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBeGreaterThan(10);
    expect(writeDBMock).toHaveBeenCalled();
    const statuses = new Set(data.map((r) => r.status));
    expect(statuses.has('Pending') || statuses.has('Due') || statuses.has('Overdue')).toBe(true);
  });
});

describe('PATCH /api/vaccinations', () => {
  const sampleRecord = {
    id: 'vac-1',
    patientId: 'patient-1',
    vaccineName: 'HepB',
    doseNumber: '1st',
    scheduledAge: 'Birth',
    status: 'Pending',
    administeredDate: null,
  };

  beforeEach(() => {
    vi.resetModules();
    readDBMock.mockReset();
    writeDBMock.mockReset();
    canAccessPatientMock.mockReset();
    writeDBMock.mockResolvedValue(undefined);
  });

  it('returns 401 when canAccessPatient fails', async () => {
    readDBMock.mockResolvedValue([{ ...sampleRecord }]);
    canAccessPatientMock.mockResolvedValue({ ok: false });

    const { PATCH } = await import('@/app/api/vaccinations/route.js');
    const res = await PATCH(
      new Request('http://localhost/api/vaccinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'vac-1',
          status: 'Completed',
          administeredDate: '2026-03-01T12:00:00.000Z',
        }),
      })
    );
    expect(res.status).toBe(401);
  });

  it('allows patient to update record when canAccessPatient ok and not asDoctor', async () => {
    readDBMock.mockResolvedValue([{ ...sampleRecord }]);
    canAccessPatientMock.mockResolvedValue({
      ok: true,
      asDoctor: false,
      session: {},
      doctor: null,
    });

    const { PATCH } = await import('@/app/api/vaccinations/route.js');
    const res = await PATCH(
      new Request('http://localhost/api/vaccinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'vac-1',
          status: 'Completed',
          administeredDate: '2026-03-01T12:00:00.000Z',
        }),
      })
    );
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.status).toBe('Completed');
    expect(writeDBMock).toHaveBeenCalled();
  });

  it('rejects doctor PATCH when not Completed with administeredDate', async () => {
    readDBMock.mockResolvedValue([{ ...sampleRecord }]);
    canAccessPatientMock.mockResolvedValue({
      ok: true,
      asDoctor: true,
      doctor: { u: 'dr1', n: 'Dr One' },
    });

    const { PATCH } = await import('@/app/api/vaccinations/route.js');
    const res = await PATCH(
      new Request('http://localhost/api/vaccinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'vac-1', status: 'Pending' }),
      })
    );
    expect(res.status).toBe(403);
  });

  it('allows doctor to mark Completed with administeredDate', async () => {
    readDBMock.mockResolvedValue([{ ...sampleRecord }]);
    canAccessPatientMock.mockResolvedValue({
      ok: true,
      asDoctor: true,
      doctor: { u: 'dr1', n: 'Dr One' },
    });

    const { PATCH } = await import('@/app/api/vaccinations/route.js');
    const res = await PATCH(
      new Request('http://localhost/api/vaccinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'vac-1',
          status: 'Completed',
          administeredDate: '2026-03-15T10:00:00.000Z',
        }),
      })
    );
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.status).toBe('Completed');
    expect(j.administeredDate).toBe('2026-03-15T10:00:00.000Z');
  });
});
