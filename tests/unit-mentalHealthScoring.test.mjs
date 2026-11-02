import { describe, it, expect } from 'vitest';
import {
  normalizeMentalHealthAssessmentType,
  interpretPhq9Total,
  interpretGad7Total,
  scoreMentalHealthAssessment,
  sumAssessmentAnswers,
} from '@/lib/mentalHealth/scoring.js';

describe('normalizeMentalHealthAssessmentType', () => {
  it('accepts PHQ9 and common variants', () => {
    expect(normalizeMentalHealthAssessmentType('PHQ9')).toBe('PHQ9');
    expect(normalizeMentalHealthAssessmentType('phq-9')).toBe('PHQ9');
    expect(normalizeMentalHealthAssessmentType('Phq9')).toBe('PHQ9');
  });

  it('accepts GAD7 and variants', () => {
    expect(normalizeMentalHealthAssessmentType('GAD7')).toBe('GAD7');
    expect(normalizeMentalHealthAssessmentType('gad-7')).toBe('GAD7');
  });

  it('rejects unknown types', () => {
    expect(normalizeMentalHealthAssessmentType('')).toBeNull();
    expect(normalizeMentalHealthAssessmentType('PHQ2')).toBeNull();
    expect(normalizeMentalHealthAssessmentType(null)).toBeNull();
  });
});

describe('interpretPhq9Total', () => {
  it('uses standard severity bands', () => {
    expect(interpretPhq9Total(0).level).toBe('None-minimal');
    expect(interpretPhq9Total(4).level).toBe('None-minimal');
    expect(interpretPhq9Total(5).level).toBe('Mild');
    expect(interpretPhq9Total(9).level).toBe('Mild');
    expect(interpretPhq9Total(10).level).toBe('Moderate');
    expect(interpretPhq9Total(14).level).toBe('Moderate');
    expect(interpretPhq9Total(15).level).toBe('Moderately Severe');
    expect(interpretPhq9Total(19).level).toBe('Moderately Severe');
    expect(interpretPhq9Total(20).level).toBe('Severe');
    expect(interpretPhq9Total(27).level).toBe('Severe');
  });
});

describe('interpretGad7Total', () => {
  it('uses standard severity bands', () => {
    expect(interpretGad7Total(0).level).toBe('Minimal');
    expect(interpretGad7Total(4).level).toBe('Minimal');
    expect(interpretGad7Total(5).level).toBe('Mild');
    expect(interpretGad7Total(9).level).toBe('Mild');
    expect(interpretGad7Total(10).level).toBe('Moderate');
    expect(interpretGad7Total(14).level).toBe('Moderate');
    expect(interpretGad7Total(15).level).toBe('Severe');
    expect(interpretGad7Total(21).level).toBe('Severe');
  });
});

describe('scoreMentalHealthAssessment', () => {
  it('scores from full PHQ-9 answer array', () => {
    const nine = [1, 1, 1, 1, 1, 1, 1, 1, 1];
    const out = scoreMentalHealthAssessment('PHQ9', nine, null);
    expect(out.score).toBe(9);
    expect(out.level).toBe('Mild');
  });

  it('scores from full GAD-7 answer array', () => {
    const seven = [2, 2, 2, 2, 2, 2, 2];
    const out = scoreMentalHealthAssessment('GAD7', seven, null);
    expect(out.score).toBe(14);
    expect(out.level).toBe('Moderate');
  });

  it('falls back to declared score when answers incomplete', () => {
    const out = scoreMentalHealthAssessment('PHQ9', [1, 2], 12);
    expect(out.score).toBe(12);
    expect(out.level).toBe('Moderate');
  });

  it('returns null when nothing usable', () => {
    expect(scoreMentalHealthAssessment('PHQ9', [], null)).toBeNull();
  });
});

describe('sumAssessmentAnswers', () => {
  it('sums numeric arrays', () => {
    expect(sumAssessmentAnswers([0, 1, 2])).toBe(3);
  });
});
