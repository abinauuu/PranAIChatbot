/**
 * Simple rule-based disposition from self-reported postpartum red flags (not a clinical scoring system).
 * @param {{ heavyBleeding?: boolean, fever?: boolean, severeHeadache?: boolean, breathless?: boolean }} answers
 */
export function scorePostpartumTriage(answers) {
  const a = answers && typeof answers === 'object' ? answers : {};
  let score = 0;
  const reasons = [];
  if (a.heavyBleeding) {
    score += 3;
    reasons.push('heavy_bleeding');
  }
  if (a.fever) {
    score += 2;
    reasons.push('fever');
  }
  if (a.severeHeadache) {
    score += 2;
    reasons.push('severe_headache');
  }
  if (a.breathless) {
    score += 3;
    reasons.push('breathlessness');
  }

  let level = 'routine';
  if (score >= 3) level = 'emergency';
  else if (score >= 1) level = 'urgent';

  return { score, level, reasons };
}
