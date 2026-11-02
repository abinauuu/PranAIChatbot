import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetServerSession = vi.fn();
const mockGetVerifiedDoctor = vi.fn();
const mockDoctorCanAccessPatient = vi.fn();

vi.mock('next-auth', () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock('@/app/api/auth/[...nextauth]/route', () => ({
  authOptions: {},
}));

vi.mock('@/lib/doctorCookie', () => ({
  getVerifiedDoctor: mockGetVerifiedDoctor,
}));

vi.mock('@/lib/doctorPatientAccess', () => ({
  doctorCanAccessPatient: mockDoctorCanAccessPatient,
}));

describe('apiAuth canAccessPatient ACL', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('allows owner patient session', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 'p1' } });
    mockGetVerifiedDoctor.mockResolvedValue(null);
    const { canAccessPatient } = await import('@/lib/apiAuth.js');
    const out = await canAccessPatient('p1');
    expect(out.ok).toBe(true);
    expect(out.asDoctor).toBe(false);
  });

  it('denies doctor when not assigned', async () => {
    mockGetServerSession.mockResolvedValue(null);
    mockGetVerifiedDoctor.mockResolvedValue({ u: 'doc1', n: 'Dr One' });
    mockDoctorCanAccessPatient.mockResolvedValue(false);
    const { canAccessPatient } = await import('@/lib/apiAuth.js');
    const out = await canAccessPatient('p9');
    expect(out.ok).toBe(false);
    expect(out.reason).toBe('doctor_not_assigned');
  });

  it('allows doctor when assigned', async () => {
    mockGetServerSession.mockResolvedValue(null);
    mockGetVerifiedDoctor.mockResolvedValue({ u: 'doc1', n: 'Dr One' });
    mockDoctorCanAccessPatient.mockResolvedValue(true);
    const { canAccessPatient } = await import('@/lib/apiAuth.js');
    const out = await canAccessPatient('p9');
    expect(out.ok).toBe(true);
    expect(out.asDoctor).toBe(true);
  });
});

