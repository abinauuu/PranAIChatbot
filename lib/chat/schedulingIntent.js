/**
 * Heuristic: user message should run the scheduling tool loop (provider search + slots).
 * Kept in sync with {@link ../../app/api/chat/route.js} `wantsSchedulingTools` logic.
 * @param {string} text
 */
export function userMessageImpliesSchedulingIntent(text) {
  const t = String(text || '').slice(0, 8000);
  if (!t.trim()) return false;

  // "appointent", "appoitment", etc. (common typos — must not require exact "appointment")
  if (
    /\b(book(ing)?|schedule|reschedule)\b/i.test(t) &&
    /\bappoin\w*\b/i.test(t) &&
    /\b(with|for|a|an|the)\b/i.test(t)
  ) {
    return true;
  }

  if (
    /\b(book(ing)?|schedule|reschedule)\b/i.test(t) &&
    /\b(doctor|provider|specialist|cardio|cardiac|clinician)\b/i.test(t)
  ) {
    return true;
  }

  if (
    /\b(book(ing)?|schedule|reschedule)\b.*\b(appointment|visit|slot)\b|\b(available\s+slots?|provider\s+availability|open\s+times)\b/i.test(t)
  ) {
    return true;
  }

  if (/\bcardio(logist|logy)?\b|\bcardiac\b/i.test(t)) {
    return true;
  }

  if (
    /\b(cardiologist|dermatologist|neurologist|orthopedist|pulmonologist|gastroenterologist|urologist|nephrologist|endocrinologist|rheumatologist|hematologist|oncologist|psychiatrist|ophthalmologist|otolaryngologist|psychologist|therapist|primary\s+care|general\s+physician|general\s+doctor|family\s+doctor)\b/i.test(
      t
    )
  ) {
    return true;
  }

  if (/\b(find|search|looking\s+for)\s+(a\s+)?(doctor|provider|specialist)\b/i.test(t)) {
    return true;
  }

  if (/\b(who\s+can\s+i\s+see|available\s+in|in\s+my\s+city|any\s+doctor)\b/i.test(t)) {
    return true;
  }

  if (/\b\w+ologist\b/i.test(t)) {
    return true;
  }

  if (/\b\w+ologists\b/i.test(t)) {
    return true;
  }

  return false;
}
