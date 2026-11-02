import { describe, it, expect } from 'vitest';
import {
  mergeCareWorkflows,
  formatCareWorkflowsSummaryForChat,
} from '../lib/patient/careWorkflows.js';

describe('mergeCareWorkflows', () => {
  it('deep merges nested objects and sets updatedAt', () => {
    const prev = {
      onboarding: { profileReviewed: true, insuranceReviewed: false },
      preOperative: { procedureDate: '2026-01-01' },
    };
    const patch = {
      onboarding: { insuranceReviewed: true },
      medications: { homeList: 'aspirin' },
    };
    const out = mergeCareWorkflows(prev, patch);
    expect(out.onboarding.profileReviewed).toBe(true);
    expect(out.onboarding.insuranceReviewed).toBe(true);
    expect(out.preOperative.procedureDate).toBe('2026-01-01');
    expect(out.medications.homeList).toBe('aspirin');
    expect(typeof out.updatedAt).toBe('string');
  });
});

describe('formatCareWorkflowsSummaryForChat', () => {
  it('returns empty string for invalid input', () => {
    expect(formatCareWorkflowsSummaryForChat(null)).toBe('');
    expect(formatCareWorkflowsSummaryForChat([])).toBe('');
  });

  it('includes filled sections with readable labels', () => {
    const s = formatCareWorkflowsSummaryForChat({
      onboarding: { profileReviewed: true, insuranceReviewed: false, emergencyContactAdded: true },
      preOperative: { procedureDate: '2026-05-01', npoNotes: 'Nothing after midnight', medsToHold: '' },
      medications: { homeList: 'Aspirin 81mg daily', dischargeList: '' },
      cancerSupport: { careTeamNotes: '', questionsForOncologist: 'Ask about scan results' },
    });
    expect(s).toContain('Getting started:');
    expect(s).toContain('Profile reviewed');
    expect(s).toContain('Emergency contact on file');
    expect(s).toContain('Before a procedure:');
    expect(s).toContain('2026-05-01');
    expect(s).toContain('Medicines at home:');
    expect(s).toContain('Aspirin');
    expect(s).toContain('Cancer care:');
    expect(s).toContain('Questions for the next visit:');
  });
});
