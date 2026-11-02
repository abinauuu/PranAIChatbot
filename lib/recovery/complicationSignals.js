/**
 * Structured post-operative check-in signals for escalation (rule-based).
 */

export function detectRecoveryComplications(checkIn = {}) {
  const pain = Number(checkIn.painLevel);
  const feverC = checkIn.feverC != null ? Number(checkIn.feverC) : null;
  const notes = String(checkIn.notes || '');
  const flags = [];

  if (!Number.isNaN(pain) && pain >= 8) flags.push('severe_pain');
  if (feverC != null && !Number.isNaN(feverC) && feverC >= 38.5) flags.push('fever');
  if (/\bred(ness)?|pus|streak/i.test(notes)) flags.push('wound_concern');
  if (/\bcalf|swollen\s+leg|dvt|pe\b/i.test(notes)) flags.push('possible_thrombosis');

  const escalate = flags.includes('possible_thrombosis') || flags.includes('severe_pain') || flags.length >= 2;

  return { flags, escalate, summary: flags.join(',') || 'none' };
}
