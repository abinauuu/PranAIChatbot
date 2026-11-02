import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockCanAccess, mockRead, mockWrite, mockGen } = vi.hoisted(() => ({
  mockCanAccess: vi.fn(),
  mockRead: vi.fn(),
  mockWrite: vi.fn(),
  mockGen: vi.fn(),
}));

vi.mock('@/lib/apiAuth', () => ({
  canAccessPatient: (...args) => mockCanAccess(...args),
}));

vi.mock('@/lib/db', () => ({
  readDB: (...args) => mockRead(...args),
  writeDB: (...args) => mockWrite(...args),
  generateId: () => mockGen(),
}));

vi.mock('@/lib/patientRouteAuth', () => ({
  guardReadPatientData: vi.fn().mockResolvedValue({}),
}));

describe('visits API', () => {
  let visitsData;
  let testsData;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    visitsData = [];
    testsData = [];
    mockGen.mockReturnValue('new-visit-id');

    mockRead.mockImplementation(async (file) => {
      if (file === 'visits.json') return visitsData;
      if (file === 'test_results.json') return testsData;
      return [];
    });
    mockWrite.mockImplementation(async (file, data) => {
      if (file === 'visits.json') visitsData = data;
      if (file === 'test_results.json') testsData = data;
    });
  });

  it('POST returns 401 when canAccessPatient denies', async () => {
    mockCanAccess.mockResolvedValue({ ok: false });
    const { POST } = await import('@/app/api/visits/route.js');
    const res = await POST(
      new Request('http://localhost/api/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: 'p1',
          doctorId: 'd1',
          date: '2026-03-30T12:00:00.000Z',
          status: 'in_progress',
        }),
      })
    );
    expect(res.status).toBe(401);
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it('POST creates in_progress visit when doctor access allowed', async () => {
    mockCanAccess.mockResolvedValue({ ok: true, asDoctor: true, doctor: { name: 'Dr. A' } });
    const { POST } = await import('@/app/api/visits/route.js');
    const res = await POST(
      new Request('http://localhost/api/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: 'p1',
          doctorId: 'd1',
          date: '2026-03-30T12:00:00.000Z',
          notes: '',
          diagnosis: '',
          status: 'in_progress',
        }),
      })
    );
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j.id).toBe('new-visit-id');
    expect(j.status).toBe('in_progress');
    expect(j.patientId).toBe('p1');
    expect(visitsData).toHaveLength(1);
    expect(visitsData[0].status).toBe('in_progress');
  });

  it('PATCH completes visit and merges testResultIds from test_results rows', async () => {
    mockCanAccess.mockResolvedValue({ ok: true, asDoctor: true });
    visitsData = [
      {
        id: 'v1',
        patientId: 'p1',
        doctorId: 'd1',
        date: '2026-03-30T10:00:00.000Z',
        notes: '',
        diagnosis: '',
        prescriptions: [],
        testResultIds: [],
        status: 'in_progress',
        createdAt: '2026-03-30T10:00:00.000Z',
        updatedAt: '2026-03-30T10:00:00.000Z',
        endedAt: null,
      },
    ];
    testsData = [
      { id: 'tr1', patientId: 'p1', visitId: 'v1', fileName: 'x.pdf' },
      { id: 'tr2', patientId: 'p1', visitId: 'other', fileName: 'y.pdf' },
    ];

    const { PATCH } = await import('@/app/api/visits/route.js');
    const res = await PATCH(
      new Request('http://localhost/api/visits', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'v1',
          patientId: 'p1',
          notes: 'SOAP note',
          diagnosis: 'Cold',
          status: 'completed',
        }),
      })
    );
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.status).toBe('completed');
    expect(j.notes).toBe('SOAP note');
    expect(j.diagnosis).toBe('Cold');
    expect(j.testResultIds).toContain('tr1');
    expect(j.testResultIds).not.toContain('tr2');
    expect(j.endedAt).toBeTruthy();
  });
});
