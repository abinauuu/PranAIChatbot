/**
 * Rule-based postpartum red flags for rapid triage routing (not a substitute for clinical judgment).
 */

const POSTPARTUM_CUE = /\b(postpartum|after\s+birth|just\s+had\s+a\s+baby|newborn|lochia)\b/i;

export function hasPostpartumCue(text) {
  return POSTPARTUM_CUE.test(String(text || ''));
}

const SEVERE_PATTERNS = [
  /\bheavy\s+bleed/i,
  /\bsoak(ing)?\s+(a\s+)?pad/i,
  /\bfever\b.*\b(102|103|104|39|40)\b/i,
  /\bsevere\s+headache\b/i,
  /\bvision\s+(blur|loss|double)/i,
  /\bchest\s+pain\b/i,
  /\bshort(ness)?\s+of\s+breath\b/i,
  /\bseizure\b/i,
  /\binfant\b.*\b(not\s+breathing|blue|limp)\b/i,
];

export function evaluatePostpartumEmergency(text) {
  const t = String(text || '');
  if (!t.trim()) return { escalate: false, score: 0, reasons: [] };
  const reasons = [];
  for (const p of SEVERE_PATTERNS) {
    if (p.test(t)) reasons.push(p.source);
  }
  const postpartumCue = POSTPARTUM_CUE.test(t);
  const escalate = reasons.length > 0 && postpartumCue;
  return { escalate, score: reasons.length, reasons, postpartumCue };
}
