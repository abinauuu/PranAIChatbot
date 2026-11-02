/**
 * In-app emergency dial targets (not EMS dispatch integration).
 * Client: NEXT_PUBLIC_EMERGENCY_TEL (ambulance / primary emergency), NEXT_PUBLIC_EMERGENCY_ALT_TEL (secondary).
 */

function digitsOnly(s, fallback) {
  const d = String(s || '').replace(/\D/g, '');
  return d || fallback;
}

export function getEmergencyPrimaryTelDigits() {
  return digitsOnly(
    typeof process.env.NEXT_PUBLIC_EMERGENCY_TEL === 'string'
      ? process.env.NEXT_PUBLIC_EMERGENCY_TEL
      : process.env.NEXT_PUBLIC_EMERGENCY_AMBULANCE_TEL,
    '102'
  );
}

export function getEmergencyAltTelDigits() {
  return digitsOnly(process.env.NEXT_PUBLIC_EMERGENCY_ALT_TEL, '112');
}

export function telHref(digits) {
  const d = digitsOnly(digits, '');
  return d ? `tel:${d}` : 'tel:112';
}
