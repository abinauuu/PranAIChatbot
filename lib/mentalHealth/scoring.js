/**
 * PHQ-9 / GAD-7 totals and interpretation bands (single source for UI + API + chat workflows).
 */

/** @returns {'PHQ9' | 'GAD7' | null} */
export function normalizeMentalHealthAssessmentType(type) {
  const t = String(type || '')
    .toUpperCase()
    .replace(/-/g, '');
  if (t === 'PHQ9' || t === 'GAD7') return t;
  return null;
}

export function sumAssessmentAnswers(answers) {
  if (answers == null) return 0;
  if (Array.isArray(answers)) {
    return answers.reduce((acc, v) => acc + (Number(v) || 0), 0);
  }
  if (typeof answers === 'object') {
    return Object.values(answers).reduce((acc, v) => acc + (Number(v) || 0), 0);
  }
  return 0;
}

function answerCount(answers) {
  if (answers == null) return 0;
  if (Array.isArray(answers)) return answers.length;
  if (typeof answers === 'object') return Object.keys(answers).length;
  return 0;
}

export function interpretPhq9Total(total) {
  const score = Number(total) || 0;
  if (score <= 4) return { level: 'None-minimal', severity: 'low', color: '#10b981' };
  if (score <= 9) return { level: 'Mild', severity: 'low', color: '#fbbf24' };
  if (score <= 14) return { level: 'Moderate', severity: 'medium', color: '#f59e0b' };
  if (score <= 19) return { level: 'Moderately Severe', severity: 'high', color: '#ea580c' };
  return { level: 'Severe', severity: 'critical', color: '#dc2626' };
}

export function interpretGad7Total(total) {
  const score = Number(total) || 0;
  if (score <= 4) return { level: 'Minimal', severity: 'low', color: '#10b981' };
  if (score <= 9) return { level: 'Mild', severity: 'low', color: '#fbbf24' };
  if (score <= 14) return { level: 'Moderate', severity: 'medium', color: '#f59e0b' };
  return { level: 'Severe', severity: 'critical', color: '#dc2626' };
}

export function scoreMentalHealthAssessment(type, answers, declaredScore) {
  const t = String(type || '').toUpperCase().replace('-', '');
  const fromAnswers = sumAssessmentAnswers(answers);
  const expectedLen = t === 'PHQ9' ? 9 : t === 'GAD7' ? 7 : 0;
  const nAns = answerCount(answers);
  if (expectedLen > 0 && nAns === expectedLen) {
    const interp = t === 'PHQ9' ? interpretPhq9Total(fromAnswers) : interpretGad7Total(fromAnswers);
    return { score: fromAnswers, ...interp };
  }
  if (declaredScore !== undefined && declaredScore !== null) {
    const n = Number(declaredScore);
    const interp =
      t === 'PHQ9'
        ? interpretPhq9Total(n)
        : t === 'GAD7'
          ? interpretGad7Total(n)
          : { level: 'Unknown', severity: 'low', color: '#64748b' };
    return { score: n, ...interp };
  }
  return null;
}
