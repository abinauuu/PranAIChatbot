import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('/api/translate validation and success', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('returns 400 when text/to missing', async () => {
    process.env.MISTRAL_API_KEY = 'dummy';
    vi.doMock('@mistralai/mistralai', () => ({
      Mistral: class {
        chat = { complete: vi.fn() };
      },
    }));
    const { POST } = await import('@/app/api/translate/route.js');
    const req = new Request('http://localhost/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('returns translated text when mistral returns content', async () => {
    process.env.MISTRAL_API_KEY = 'dummy';
    const complete = vi.fn().mockResolvedValue({
      choices: [{ message: { content: 'नमस्ते' } }],
    });
    vi.doMock('@mistralai/mistralai', () => ({
      Mistral: class {
        chat = { complete };
      },
    }));
    const { POST } = await import('@/app/api/translate/route.js');
    const req = new Request('http://localhost/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello', to: 'Hindi' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.translatedText).toBe('नमस्ते');
  });
});

