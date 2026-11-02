import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getEhrSyncReadinessSummary } from '@/lib/ehr/syncReadiness.js';

describe('getEhrSyncReadinessSummary', () => {
  beforeEach(() => {
    vi.stubEnv('EHR_CACHE_WEBHOOK_SECRET', '');
    vi.stubEnv('EHR_FHIR_SUBSCRIPTION_SECRET', '');
    vi.stubEnv('NEXT_PUBLIC_EHR_SLOTS_POLL_MS', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns model and invalidation paths', async () => {
    const s = await getEhrSyncReadinessSummary();
    expect(s.model).toBe('pull_cache_invalidate');
    expect(s.invalidation.paths.cacheInvalidate).toContain('cache-invalidate');
    expect(Array.isArray(s.envHints)).toBe(true);
    expect(s.tieredSlotTtl).toBeDefined();
    expect(s.metrics).toBeDefined();
  });
});
