import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheGet, cacheSet, cacheDel, cacheClear } from '@/lib/ehr/cache';

describe('ehr cache helpers', () => {
  beforeEach(() => {
    cacheClear();
    vi.useRealTimers();
  });

  it('returns null for missing key', () => {
    expect(cacheGet('missing')).toBeNull();
  });

  it('stores and returns value without ttl', () => {
    cacheSet('k1', { a: 1 });
    expect(cacheGet('k1')).toEqual({ a: 1 });
  });

  it('expires value after ttl', () => {
    vi.useFakeTimers();
    cacheSet('k2', 'v2', { ttlMs: 100 });
    expect(cacheGet('k2')).toBe('v2');
    vi.advanceTimersByTime(101);
    expect(cacheGet('k2')).toBeNull();
  });

  it('does not expire with ttlMs zero', () => {
    vi.useFakeTimers();
    cacheSet('k3', 'v3', { ttlMs: 0 });
    vi.advanceTimersByTime(10_000);
    expect(cacheGet('k3')).toBe('v3');
  });

  it('does not expire with negative ttl', () => {
    vi.useFakeTimers();
    cacheSet('k4', 'v4', { ttlMs: -5 });
    vi.advanceTimersByTime(10_000);
    expect(cacheGet('k4')).toBe('v4');
  });

  it('deletes single key', () => {
    cacheSet('a', 1);
    cacheSet('b', 2);
    cacheDel('a');
    expect(cacheGet('a')).toBeNull();
    expect(cacheGet('b')).toBe(2);
  });

  it('clear without prefix removes all keys', () => {
    cacheSet('x:1', 1);
    cacheSet('x:2', 2);
    cacheClear();
    expect(cacheGet('x:1')).toBeNull();
    expect(cacheGet('x:2')).toBeNull();
  });

  it('clear with prefix removes only matching keys', () => {
    cacheSet('ehr:hospitals', ['h']);
    cacheSet('ehr:providers:h1', ['p']);
    cacheSet('other:key', 'v');
    cacheClear('ehr:');
    expect(cacheGet('ehr:hospitals')).toBeNull();
    expect(cacheGet('ehr:providers:h1')).toBeNull();
    expect(cacheGet('other:key')).toBe('v');
  });

  it('prefix clear works with numeric-like keys', () => {
    cacheSet('12-a', 'a');
    cacheSet('12-b', 'b');
    cacheSet('13-a', 'c');
    cacheClear('12-');
    expect(cacheGet('12-a')).toBeNull();
    expect(cacheGet('12-b')).toBeNull();
    expect(cacheGet('13-a')).toBe('c');
  });

  it('expired read evicts key and returns null repeatedly', () => {
    vi.useFakeTimers();
    cacheSet('exp', 'value', { ttlMs: 10 });
    vi.advanceTimersByTime(11);
    expect(cacheGet('exp')).toBeNull();
    expect(cacheGet('exp')).toBeNull();
  });

  it('overwriting key replaces previous value', () => {
    cacheSet('same', 'first');
    cacheSet('same', 'second');
    expect(cacheGet('same')).toBe('second');
  });

  it('stores object identity as value', () => {
    const obj = { n: 1 };
    cacheSet('obj', obj);
    expect(cacheGet('obj')).toBe(obj);
  });
});
