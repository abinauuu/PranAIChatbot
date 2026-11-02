import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetServerSession = vi.fn();
const mockReadDB = vi.fn();
const mockWriteDB = vi.fn();
const mockGenerateId = vi.fn(() => 'appt-local-1');
const mockCreateEhrAppointment = vi.fn();
const mockCancelEhrAppointment = vi.fn();
const mockVerifyEhrSlotForBooking = vi.fn();
const mockInvalidateEhrCachesForHospital = vi.fn();

vi.mock('next-auth', () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock('@/lib/db', () => ({
  readDB: mockReadDB,
  writeDB: mockWriteDB,
  generateId: mockGenerateId,
}));

vi.mock('@/lib/ehr/appointments', () => ({
  createEhrAppointment: mockCreateEhrAppointment,
  cancelEhrAppointment: mockCancelEhrAppointment,
}));

vi.mock('@/lib/ehr/slots', () => ({
  verifyEhrSlotForBooking: mockVerifyEhrSlotForBooking,
}));

vi.mock('@/lib/ehr/availability', () => ({
  invalidateEhrCachesForHospital: mockInvalidateEhrCachesForHospital,
}));

vi.mock('@/app/api/auth/[...nextauth]/route', () => ({
  authOptions: {},
}));

describe('appointments route integration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('POST returns 400 when urgency is emergency', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'p1' } });

    const { POST } = await import('@/app/api/appointments/route.js');
    const req = new Request('http://localhost/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'p1',
        patientName: 'Alice',
        doctorName: 'Dr A',
        doctorType: 'General',
        slot: '2026-04-10 | 10:00',
        urgency: 'emergency',
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('EMERGENCY_NOT_BOOKABLE');
    expect(mockWriteDB).not.toHaveBeenCalled();
  });

  it('POST returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const { POST } = await import('@/app/api/appointments/route.js');
    const req = new Request('http://localhost/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('POST returns 502 when EHR create fails (no local row persisted)', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'p1' } });
    mockReadDB.mockResolvedValueOnce([]);
    mockCreateEhrAppointment.mockRejectedValue(new Error('ehr down'));
    mockInvalidateEhrCachesForHospital.mockResolvedValue({ deleted: 0, deletedRedis: 0 });

    const { POST } = await import('@/app/api/appointments/route.js');
    const req = new Request('http://localhost/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'p1',
        patientName: 'Alice',
        doctorName: 'Dr A',
        doctorType: 'General',
        slot: '2026-04-10T10:00:00Z | 10:00',
        hospitalId: 'h1',
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.code).toBe('EHR_UNAVAILABLE');
    expect(body.error).toContain('ehr down');
    expect(mockWriteDB).not.toHaveBeenCalled();
  });

  it('POST returns 409 when pre-verify says slot is not free', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'p1' } });
    mockReadDB.mockResolvedValueOnce([]);
    mockVerifyEhrSlotForBooking.mockResolvedValue({
      ok: false,
      code: 'SLOT_UNAVAILABLE',
      message: 'Slot taken',
    });

    const { POST } = await import('@/app/api/appointments/route.js');
    const req = new Request('http://localhost/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'p1',
        patientName: 'Alice',
        doctorName: 'Dr A',
        doctorType: 'General',
        slot: '2026-04-10T10:00:00Z | 10:00',
        hospitalId: 'h1',
        slotId: 'slot-1',
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe('SLOT_UNAVAILABLE');
    expect(mockCreateEhrAppointment).not.toHaveBeenCalled();
    expect(mockWriteDB).not.toHaveBeenCalled();
  });

  it('POST stores EHR appointment id on success', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'p1' } });
    mockReadDB.mockResolvedValueOnce([]);
    mockReadDB.mockResolvedValueOnce([]);
    mockCreateEhrAppointment.mockResolvedValue({ appointmentId: 'ehr-123', etag: 'W/"2"' });
    mockInvalidateEhrCachesForHospital.mockResolvedValue({ deleted: 1, deletedRedis: 0 });
    mockVerifyEhrSlotForBooking.mockResolvedValue({ ok: true, resource: {} });

    const { POST } = await import('@/app/api/appointments/route.js');
    const req = new Request('http://localhost/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: 'p1',
        patientName: 'Alice',
        doctorName: 'Dr A',
        slot: '2026-04-10T10:00:00Z | 10:00',
        hospitalId: 'h1',
      }),
    });
    const res = await POST(req);
    const body = await res.json();
    expect(body.syncStatus).toBe('synced');
    expect(body.ehr.appointmentId).toBe('ehr-123');
  });
});

describe('appointments cancel patch integration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('PATCH cancel calls EHR cancel and persists synced status', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'p1' } });
    const apptRow = {
      id: 'a1',
      patientId: 'p1',
      status: 'Booked',
      syncStatus: 'pending',
      ehr: { hospitalId: 'h1', appointmentId: 'ehr-1', etag: 'W/"2"' },
    };
    mockReadDB.mockResolvedValue([apptRow]);
    mockCancelEhrAppointment.mockResolvedValue({ etag: 'W/"3"' });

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
    expect(body.syncStatus).toBe('synced');
  });
});

