import { describe, it, expect } from 'vitest';
import {
  shouldTriggerChronicCareFlow,
  profileLabelToChronicPlanKey,
  detectChronicCondition,
} from '../lib/chronicCare.js';

describe('chronicCare', () => {
  it('detects diabetes keywords', () => {
    expect(detectChronicCondition('my blood sugar is high')).toBe('diabetes');
  });

  it('blocks chronic shortcut when acute phrases present', () => {
    expect(shouldTriggerChronicCareFlow('diabetes and chest pain').condition).toBeNull();
    expect(shouldTriggerChronicCareFlow("can't breathe, I have asthma").condition).toBeNull();
  });

  it('maps profile labels to plan keys', () => {
    expect(profileLabelToChronicPlanKey('Type 2 Diabetes')).toBe('diabetes');
    expect(profileLabelToChronicPlanKey('Hypertension')).toBe('hypertension');
    expect(profileLabelToChronicPlanKey('Asthma')).toBe('asthma');
    expect(profileLabelToChronicPlanKey('Unknown thing')).toBeNull();
  });
});
