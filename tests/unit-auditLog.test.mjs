import { describe, it, expect } from 'vitest';
import { auditFingerprint } from '@/lib/auditLog';

describe('auditLog', () => {
  it('auditFingerprint is stable for same input', () => {
    expect(auditFingerprint('thread-1')).toBe(auditFingerprint('thread-1'));
  });

  it('auditFingerprint differs for different inputs', () => {
    expect(auditFingerprint('a')).not.toBe(auditFingerprint('b'));
  });
});
