/**
 * Conservative phrase match for immediate emergency routing (not a clinical assessment).
 * Used to override LLM follow-ups when the complaint already implies high acuity.
 */

const LEGACY_HIGH_ACUITY =
  /(chest\s*pain|heart\s*attack|stroke|difficulty\s*breathing|severe\s*bleeding|unconscious|collapse|severe\s*chest\s*pressure|thunderclap|worst\s+headache|suicidal|self[- ]harm|unable\s+to\s+breathe|can't\s+breathe|cannot\s+breathe|severe\s+abdominal|ruptur|unbearable\s+pain|sudden\s+severe\s+pain)/i;

/**
 * @param {unknown} text
 * @returns {boolean}
 */
export function chiefComplaintImpliesImmediateEmergency(text) {
  const raw = String(text || '');
  const t = raw.toLowerCase();
  if (!t.trim()) return false;

  if (LEGACY_HIGH_ACUITY.test(raw)) return true;

  if (/\b(severe|heavy|profuse|uncontrolled|won't\s+stop|wont\s+stop)\s+bleed(ing|s)?\b/.test(t)) return true;
  if (/\bbleed(ing|s)?\s+heavily\b/.test(t)) return true;

  if (
    /\b(head|scalp|skull|face|forehead|brain)\b[\s\S]{0,80}\b(bleed|bleeding|blood)\b/.test(t)
  ) {
    return true;
  }
  if (
    /\b(bleed|bleeding)\b[\s\S]{0,80}\b(head|scalp|skull|face|forehead|brain)\b/.test(t)
  ) {
    return true;
  }

  if (/\b(vomit|vomiting|throwing\s+up|cough|coughing\s+up)\s+(up\s+)?blood\b/.test(t)) return true;

  if (/\b(slurred\s+speech|facial\s+droop)\b/.test(t)) return true;

  return false;
}
