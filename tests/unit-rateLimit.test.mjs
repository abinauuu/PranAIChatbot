import { describe, it, expect } from 'vitest';
import { rateLimit, clientKey } from '../lib/rateLimit.js';

describe('rateLimit', () => {
  it('allows requests up to max within window', () => {
    const key = `rl-ok-${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      expect(rateLimit(key, { windowMs: 60_000, max: 3 }).ok).toBe(true);
    }
  });

  it('rejects after exceeding max', () => {
    const key = `rl-fail-${Date.now()}`;
    expect(rateLimit(key, { windowMs: 60_000, max: 2 }).ok).toBe(true);
    expect(rateLimit(key, { windowMs: 60_000, max: 2 }).ok).toBe(true);
    const third = rateLimit(key, { windowMs: 60_000, max: 2 });
    expect(third.ok).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThan(0);
  });
});

describe('clientKey', () => {
  it('uses first x-forwarded-for address', () => {
    const req = new Request('http://localhost/', {
      headers: { 'x-forwarded-for': '203.0.113.1, 10.0.0.1' },
    });
    expect(clientKey(req)).toBe('203.0.113.1');
  });

  it('falls back to unknown', () => {
    const req = new Request('http://localhost/');
    expect(clientKey(req)).toBe('unknown');
  });
});
