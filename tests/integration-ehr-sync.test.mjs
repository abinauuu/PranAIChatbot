import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetServerSession = vi.fn();
const mockGetVerifiedDoctor = vi.fn();
const mockSyncEhrAppointments = vi.fn();

vi.mock('next-auth', () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock('@/app/api/auth/[...nextauth]/route', () => ({
  authOptions: {},
}));

vi.mock('@/lib/doctorCookie', () => ({
  getVerifiedDoctor: mockGetVerifiedDoctor,
}));

vi.mock('@/lib/ehr/appointmentsIngest', () => ({
  syncEhrAppointments: mockSyncEhrAppointments,
}));

describe('ehr sync endpoints integration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('cron sync endpoint returns 401 for missing bearer', async () => {
    process.env.CRON_SECRET = 'secret';
    const { POST } = await import('@/app/api/cron/sync-appointments/route.js');
    const req = new Request('http://localhost/api/cron/sync-appointments', { method: 'POST' });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('manual ehr sync returns 401 when no patient session and no doctor cookie', async () => {
    mockGetServerSession.mockResolvedValue(null);
    mockGetVerifiedDoctor.mockResolvedValue(null);
    const { POST } = await import('@/app/api/ehr/sync-appointments/route.js');
    const req = new Request('http://localhost/api/ehr/sync-appointments', { method: 'POST' });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('manual ehr sync returns 200 for doctor cookie', async () => {
    mockGetServerSession.mockResolvedValue(null);
    mockGetVerifiedDoctor.mockResolvedValue({ u: 'doc1', n: 'Dr One' });
    mockSyncEhrAppointments.mockResolvedValue({ ok: true, hospitals: 1 });
    const { POST } = await import('@/app/api/ehr/sync-appointments/route.js');
    const req = new Request('http://localhost/api/ehr/sync-appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hospitalIds: ['h1'] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });
});

