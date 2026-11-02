import { describe, it, expect } from 'vitest';
import {
  evaluatePostpartumEmergency,
  hasPostpartumCue,
} from '@/lib/triage/postpartumEmergency';
import { detectRecoveryComplications } from '@/lib/recovery/complicationSignals';

describe('clinical rule helpers', () => {
  it('escalates postpartum with red flag text', () => {
    const r = evaluatePostpartumEmergency('I just had a baby and have heavy bleeding soaking pads');
    expect(r.postpartumCue).toBe(true);
    expect(r.escalate).toBe(true);
  });

  it('does not escalate without postpartum context', () => {
    const r = evaluatePostpartumEmergency('I have heavy bleeding from a cut');
    expect(r.escalate).toBe(false);
  });

  it('hasPostpartumCue detects context', () => {
    expect(hasPostpartumCue('I am postpartum and tired')).toBe(true);
    expect(hasPostpartumCue('lochia seems heavy')).toBe(true);
    expect(hasPostpartumCue('general fatigue')).toBe(false);
  });

  it('detects recovery complications', () => {
    const r = detectRecoveryComplications({ painLevel: 9, feverC: 39, notes: 'redness and pus at incision' });
    expect(r.flags.length).toBeGreaterThan(0);
    expect(r.escalate).toBe(true);
  });
});
