import { describe, it, expect } from 'vitest';
import { resolveNextAuthSecret } from '@/lib/nextAuthSecret';

describe('resolveNextAuthSecret', () => {
  it('returns env value in production', () => {
    const oldNodeEnv = process.env.NODE_ENV;
    const oldSecret = process.env.NEXTAUTH_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.NEXTAUTH_SECRET = 'prod-secret';
    expect(resolveNextAuthSecret()).toBe('prod-secret');
    process.env.NODE_ENV = oldNodeEnv;
    process.env.NEXTAUTH_SECRET = oldSecret;
  });

  it('throws in production when secret missing', () => {
    const oldNodeEnv = process.env.NODE_ENV;
    const oldSecret = process.env.NEXTAUTH_SECRET;
    process.env.NODE_ENV = 'production';
    delete process.env.NEXTAUTH_SECRET;
    expect(() => resolveNextAuthSecret()).toThrow('NEXTAUTH_SECRET is required in production');
    process.env.NODE_ENV = oldNodeEnv;
    process.env.NEXTAUTH_SECRET = oldSecret;
  });

  it('does not throw during the production build phase when secret missing', () => {
    const oldNodeEnv = process.env.NODE_ENV;
    const oldSecret = process.env.NEXTAUTH_SECRET;
    const oldPhase = process.env.NEXT_PHASE;
    process.env.NODE_ENV = 'production';
    process.env.NEXT_PHASE = 'phase-production-build';
    delete process.env.NEXTAUTH_SECRET;
    expect(resolveNextAuthSecret()).toBe('dev-only-nextauth-secret');
    process.env.NODE_ENV = oldNodeEnv;
    process.env.NEXTAUTH_SECRET = oldSecret;
    if (oldPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = oldPhase;
  });

  it('uses dev fallback when unset outside production', () => {
    const oldNodeEnv = process.env.NODE_ENV;
    const oldSecret = process.env.NEXTAUTH_SECRET;
    process.env.NODE_ENV = 'test';
    delete process.env.NEXTAUTH_SECRET;
    expect(resolveNextAuthSecret()).toBe('dev-only-nextauth-secret');
    process.env.NODE_ENV = oldNodeEnv;
    process.env.NEXTAUTH_SECRET = oldSecret;
  });

  it('uses env in development when present', () => {
    const oldNodeEnv = process.env.NODE_ENV;
    const oldSecret = process.env.NEXTAUTH_SECRET;
    process.env.NODE_ENV = 'development';
    process.env.NEXTAUTH_SECRET = 'dev-secret';
    expect(resolveNextAuthSecret()).toBe('dev-secret');
    process.env.NODE_ENV = oldNodeEnv;
    process.env.NEXTAUTH_SECRET = oldSecret;
  });

  it('uses fallback when env is empty string', () => {
    const oldNodeEnv = process.env.NODE_ENV;
    const oldSecret = process.env.NEXTAUTH_SECRET;
    process.env.NODE_ENV = 'test';
    process.env.NEXTAUTH_SECRET = '';
    expect(resolveNextAuthSecret()).toBe('dev-only-nextauth-secret');
    process.env.NODE_ENV = oldNodeEnv;
    process.env.NEXTAUTH_SECRET = oldSecret;
  });
});
