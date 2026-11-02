import { describe, it, expect } from 'vitest';
import { scorePostpartumTriage } from '../lib/pathways/postpartumTriage.js';

describe('scorePostpartumTriage', () => {
  it('emergency on heavy bleeding', () => {
    const o = scorePostpartumTriage({ heavyBleeding: true });
    expect(o.level).toBe('emergency');
    expect(o.reasons).toContain('heavy_bleeding');
  });

  it('routine when empty', () => {
    const o = scorePostpartumTriage({});
    expect(o.level).toBe('routine');
  });
});
