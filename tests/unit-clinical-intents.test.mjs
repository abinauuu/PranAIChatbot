import { describe, it, expect } from 'vitest';
import {
  normalizeClinicalIntent,
  mergeRouterClinicalIntent,
  defaultIntentForWorkflow,
  CLINICAL_INTENT_GENERAL,
  CLINICAL_INTENTS,
} from '../lib/workflows/intents.js';

describe('clinical intents', () => {
  it('normalizes known ids', () => {
    expect(normalizeClinicalIntent('chest_pain_triage')).toBe('chest_pain_triage');
    expect(normalizeClinicalIntent('  CHEST_PAIN_TRIAGE  ')).toBe('chest_pain_triage');
  });

  it('maps aliases', () => {
    expect(normalizeClinicalIntent('gad7')).toBe('mental_health_screening');
    expect(normalizeClinicalIntent('unknown_xyz')).toBe(CLINICAL_INTENT_GENERAL);
  });

  it('registry has 14 product intents', () => {
    expect(CLINICAL_INTENTS.length).toBe(14);
  });

  it('mergeRouterClinicalIntent infers from workflow when model omits intent', () => {
    const data = mergeRouterClinicalIntent(
      { currentWorkflow: 'ONBOARDING', step: 'consent' },
      { suggestedUrgency: 'routine' }
    );
    expect(data.clinicalIntent).toBe('new_patient_onboarding');
    expect(data.suggestedUrgency).toBe('routine');
    expect(data.intentStepIndex).toBe(0);
  });

  it('mergeRouterClinicalIntent respects model clinicalIntent', () => {
    const data = mergeRouterClinicalIntent(
      { currentWorkflow: 'CARE', step: 'x', clinicalIntent: 'cancer_coordination' },
      {}
    );
    expect(data.clinicalIntent).toBe('cancer_coordination');
  });

  it('defaultIntentForWorkflow postpartum hint', () => {
    expect(defaultIntentForWorkflow('TRIAGE', 'Postpartum bleeding')).toBe('emergency_postpartum');
  });
});
