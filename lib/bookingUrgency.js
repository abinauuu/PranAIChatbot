/**
 * Single source of truth for appointment urgency strings (portal + legacy register flow).
 * API persists `urgency` on appointments as one of: routine | urgent | emergency.
 */

export const BOOKING_URGENCY_LEVELS = ['routine', 'urgent', 'emergency'];

/**
 * @param {unknown} raw
 * @returns {'routine'|'urgent'|'emergency'}
 */
export function normalizeBookingUrgency(raw) {
  const u = String(raw || 'routine').toLowerCase().trim();
  return BOOKING_URGENCY_LEVELS.includes(u) ? u : 'routine';
}

export function isEmergencyUrgency(raw) {
  return normalizeBookingUrgency(raw) === 'emergency';
}

const URGENCY_RANK = { routine: 0, urgent: 1, emergency: 2 };

/**
 * Prefer the stricter level so chat / router hints are not downgraded by a looser model value.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {'routine'|'urgent'|'emergency'}
 */
export function strictestUrgency(a, b) {
  const ua = normalizeBookingUrgency(a);
  const ub = normalizeBookingUrgency(b);
  return URGENCY_RANK[ua] >= URGENCY_RANK[ub] ? ua : ub;
}
