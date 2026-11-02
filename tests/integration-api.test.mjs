import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('API integration: /api/translate', () => {
  beforeEach(() => {
    vi.resetModules();
    delete process.env.MISTRAL_API_KEY;
  });

  it('returns 503 when translation provider is not configured', async () => {
    const { POST } = await import('@/app/api/translate/route.js');
    const req = new Request('http://localhost/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'hello', to: 'Hindi' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(503);
  });
});

describe('API integration: /api/test-results/upload', () => {
  beforeEach(() => {
    vi.resetModules();
    delete process.env.DOCUMENT_ENCRYPTION_KEY;
  });

  it('returns 503 when document encryption is not configured', async () => {
    const { POST } = await import('@/app/api/test-results/upload/route.js');
    const req = new Request('http://localhost/api/test-results/upload', { method: 'POST' });
    const res = await POST(req);
    expect(res.status).toBe(503);
  });

  it('returns 400 when file/patientId is missing', async () => {
    process.env.DOCUMENT_ENCRYPTION_KEY = 'test-key-123456';
    const { POST } = await import('@/app/api/test-results/upload/route.js');
    const form = new FormData();
    form.append('patientId', 'p1');
    const req = new Request('http://localhost/api/test-results/upload', { method: 'POST', body: form });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

describe('API integration: /api/test-results/file/[id]', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('returns 404 when file id does not exist', async () => {
    const { GET } = await import('@/app/api/test-results/file/[id]/route.js');
    const req = new Request('http://localhost/api/test-results/file/nonexistent', { method: 'GET' });
    const res = await GET(req, { params: { id: 'nonexistent' } });
    expect(res.status).toBe(404);
  });
});

