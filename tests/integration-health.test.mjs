import { describe, it, expect, vi, afterEach } from 'vitest';

describe('/api/health', () => {
  afterEach(() => {
    delete process.env.HEALTH_CHECK_SECRET;
  });

  it('returns integration flags when not in production', async () => {
    vi.resetModules();
    const { GET } = await import('@/app/api/health/route.js');
    const res = await GET(new Request('http://localhost/api/health'));
    const body = await res.json();
    expect(body).toHaveProperty('mistral');
    expect(body).toHaveProperty('pinecone');
  });

  it('returns minimal body in production without bearer secret', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    delete process.env.HEALTH_CHECK_SECRET;
    vi.resetModules();
    const { GET } = await import('@/app/api/health/route.js');
    const res = await GET(new Request('http://localhost/api/health'));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty('mistral');
    process.env.NODE_ENV = prev;
    vi.resetModules();
  });

  it('returns full body in production with valid bearer', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.HEALTH_CHECK_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.HEALTH_CHECK_SECRET = 'test-health-secret';
    vi.resetModules();
    const { GET } = await import('@/app/api/health/route.js');
    const res = await GET(
      new Request('http://localhost/api/health', {
        headers: { Authorization: 'Bearer test-health-secret' },
      })
    );
    const body = await res.json();
    expect(body).toHaveProperty('mistral');
    expect(body).toHaveProperty('ehrSlotSync');
    expect(body.ehrSlotSync?.model).toBe('pull_cache_invalidate');
    process.env.NODE_ENV = prevEnv;
    process.env.HEALTH_CHECK_SECRET = prevSecret;
    vi.resetModules();
  });
});
