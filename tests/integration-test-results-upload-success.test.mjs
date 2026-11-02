import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCanAccessPatient = vi.fn();
const mockReadDB = vi.fn();
const mockWriteDB = vi.fn();
const mockGenerateId = vi.fn();

vi.mock('@/lib/apiAuth', () => ({
  canAccessPatient: mockCanAccessPatient,
}));

vi.mock('@/lib/db', () => ({
  readDB: mockReadDB,
  writeDB: mockWriteDB,
  generateId: mockGenerateId,
}));

vi.mock('fs', () => ({
  default: {
    existsSync: vi.fn(() => true),
    mkdirSync: vi.fn(),
    writeFileSync: vi.fn(),
  },
}));

describe('test-results upload success path', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.DOCUMENT_ENCRYPTION_KEY = 'sixteen-byte-key!!';
    mockCanAccessPatient.mockResolvedValue({ ok: true, asDoctor: false, doctor: null });
    mockReadDB.mockResolvedValue([]);
    mockGenerateId.mockReset();
    mockGenerateId.mockReturnValueOnce('result-row-id').mockReturnValueOnce('file-storage-id');
  });

  it('returns 201 with fileUrl pointing to download route', async () => {
    const { POST } = await import('@/app/api/test-results/upload/route.js');
    const form = new FormData();
    form.append('patientId', 'patient-99');
    form.append(
      'file',
      new File([new Uint8Array([1, 2, 3, 4])], 'cbc.pdf', { type: 'application/pdf' })
    );

    const req = new Request('http://localhost/api/test-results/upload', {
      method: 'POST',
      body: form,
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe('result-row-id');
    expect(body.fileId).toBe('file-storage-id');
    expect(body.fileUrl).toContain('/api/test-results/file/file-storage-id');
    expect(mockWriteDB).toHaveBeenCalled();
  });
});
