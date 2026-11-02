import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetServerSession = vi.fn();
const mockReadDB = vi.fn();
const mockWriteDB = vi.fn();
const mockCancelEhrAppointment = vi.fn();

vi.mock('next-auth', () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock('@/lib/db', () => ({
  readDB: mockReadDB,
  writeDB: mockWriteDB,
}));

vi.mock('@/lib/ehr/appointments', () => ({
  cancelEhrAppointment: mockCancelEhrAppointment,
}));

vi.mock('@/app/api/auth/[...nextauth]/route', () => ({
  authOptions: {},
}));

describe('appointments PATCH cancel when EHR fails', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('sets syncStatus error and ehrError when cancelEhrAppointment throws', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'p1' } });
    mockReadDB.mockResolvedValue([
      {
        id: 'a1',
        patientId: 'p1',
        status: 'Booked',
        ehr: { hospitalId: 'h1', appointmentId: 'ehr-1', etag: 'W/"1"' },
      },
    ]);
    mockCancelEhrAppointment.mockRejectedValue(new Error('FHIR conflict'));

    const { PATCH } = await import('@/app/api/appointments/[id]/route.js');
    const req = new Request('http://localhost/api/appointments/a1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: 'a1' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('Cancelled');
    expect(body.syncStatus).toBe('error');
    expect(body.ehrError).toContain('FHIR conflict');
  });
});
