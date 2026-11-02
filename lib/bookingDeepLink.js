/**
 * Patient booking deep links for scheduling agent replies (markdown-friendly paths).
 * Matches query params consumed by {@link ../../app/patient/appointments/AppointmentBookingClient.js}.
 */

/**
 * @param {{ specialtySlug: string; prefDoctorName?: string | null; hospitalId?: string | null; from?: 'care' | 'chat' | 'agent' }} p
 * @returns {string} Path beginning with /patient/appointments/book
 */
export function buildPatientBookingPath(p) {
  const specialty = String(p.specialtySlug || '').trim() || 'general-physician';
  const qs = new URLSearchParams();
  qs.set('specialty', specialty);
  const name = typeof p.prefDoctorName === 'string' ? p.prefDoctorName.trim() : '';
  if (name) qs.set('prefDoctorName', name);
  const hid = typeof p.hospitalId === 'string' ? p.hospitalId.trim() : '';
  if (hid) qs.set('hospitalId', hid);
  const from = p.from || 'agent';
  if (from) qs.set('from', from);
  return `/patient/appointments/book?${qs.toString()}`;
}

/**
 * Absolute URL on the current origin (for docs / server logging only).
 * @param {Parameters<typeof buildPatientBookingPath>[0]} p
 * @param {string} [origin]
 */
export function buildPatientBookingUrl(p, origin = '') {
  const path = buildPatientBookingPath(p);
  if (!origin) return path;
  return `${origin.replace(/\/+$/, '')}${path}`;
}
