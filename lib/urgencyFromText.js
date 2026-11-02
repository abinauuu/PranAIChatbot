/**
 * Keyword-based urgency from free text (home chat handoff, legacy flows).
 * Not clinical advice — mirrors prior inline logic in app/page.js.
 */

import { chiefComplaintImpliesImmediateEmergency } from '@/lib/triage/emergencyChiefComplaint';

const EMERGENCY_KEYWORDS = [
  'chest pain',
  'breathless',
  'shortness of breath',
  'unconscious',
  'faint',
  'severe bleeding',
  'heart pain',
];

const URGENT_KEYWORDS = ['severe pain', 'high fever', 'worsening', 'persistent pain'];

/**
 * @param {unknown} text
 * @returns {'routine'|'urgent'|'emergency'}
 */
export function classifyUrgencyFromText(text) {
  const s = String(text || '').toLowerCase();
  if (chiefComplaintImpliesImmediateEmergency(text)) return 'emergency';
  if (EMERGENCY_KEYWORDS.some((k) => s.includes(k))) return 'emergency';
  if (URGENT_KEYWORDS.some((k) => s.includes(k))) return 'urgent';
  return 'routine';
}
