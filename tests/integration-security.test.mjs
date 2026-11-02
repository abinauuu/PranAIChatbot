import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCanAccessPatient = vi.fn();
const mockReadDB = vi.fn();

vi.mock('@/lib/apiAuth', () => ({
  canAccessPatient: mockCanAccessPatient,
}));

vi.mock('@/lib/db', () => ({
  readDB: mockReadDB,
  writeDB: vi.fn(),
  generateId: vi.fn(() => 'id-1'),
}));

describe('secure upload/download integration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('test-results upload returns 401 when canAccessPatient is false', async () => {
    process.env.DOCUMENT_ENCRYPTION_KEY = 'secure-key';
    mockCanAccessPatient.mockResolvedValue({ ok: false });
    const { POST } = await import('@/app/api/test-results/upload/route.js');
    const form = new FormData();
    form.append('patientId', 'p1');
    form.append('file', new File([new Uint8Array([1, 2, 3])], 'lab.pdf', { type: 'application/pdf' }));
    const req = new Request('http://localhost/api/test-results/upload', { method: 'POST', body: form });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('test-results file returns 401 when access denied', async () => {
    mockReadDB.mockResolvedValue([{ fileId: 'f1', patientId: 'p1', fileName: 'x.pdf', mime: 'application/pdf' }]);
    mockCanAccessPatient.mockResolvedValue({ ok: false });
    const { GET } = await import('@/app/api/test-results/file/[id]/route.js');
    const req = new Request('http://localhost/api/test-results/file/f1', { method: 'GET' });
    const res = await GET(req, { params: { id: 'f1' } });
    expect(res.status).toBe(401);
  });

  it('patient-documents POST returns 503 when encryption key missing', async () => {
    delete process.env.DOCUMENT_ENCRYPTION_KEY;
    const { POST } = await import('@/app/api/patient-documents/route.js');
    const req = new Request('http://localhost/api/patient-documents', { method: 'POST' });
    const res = await POST(req);
    expect(res.status).toBe(503);
  });
});

