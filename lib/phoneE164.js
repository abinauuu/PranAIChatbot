/**
 * Normalize a mobile / WhatsApp dial string toward E.164-style (+…).
 * @param {string|null|undefined} mobile
 * @returns {string|null}
 */
export function normalizePhoneE164(mobile) {
  const d = String(mobile || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.length === 10) return `+91${d}`;
  if (d.startsWith('91') && d.length === 12) return `+${d}`;
  if (mobile?.trim().startsWith('+')) return mobile.trim();
  return `+${d}`;
}
