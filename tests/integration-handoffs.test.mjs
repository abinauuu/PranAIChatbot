import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const { mockGuardReadPatientData } = vi.hoisted(() => ({
  mockGuardReadPatientData: vi.fn(),
}));

vi.mock('@/lib/patientRouteAuth', () => ({
  guardReadPatientData: mockGuardReadPatientData,
}));

describe('handoffs GET authorization', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('returns 401 when guard denies access', async () => {
    mockGuardReadPatientData.mockResolvedValue({
      error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    });
    const { GET } = await import('@/app/api/handoffs/route.js');
    const req = new Request('http://localhost/api/handoffs?patientId=p1');
    const res = await GET(req);
    expect(res.status).toBe(401);
  });
});
