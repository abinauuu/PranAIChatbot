/**
 * @param {unknown} preferences — User.preferences JSON
 * @param {string} hospitalId
 * @returns {{ reference: string, patientId: string, display?: string|null } | null}
 */
export function getEhrPatientRefForHospital(preferences, hospitalId) {
  const hid = String(hospitalId || '').trim();
  if (!hid) return null;
  const p = preferences && typeof preferences === 'object' ? preferences : {};
  const ehr = /** @type {{ patientRefsByHospital?: Record<string, { reference?: string, patientId?: string }> }} */ (
    p.ehr || {}
  );
  const row = ehr.patientRefsByHospital?.[hid];
  if (!row || typeof row !== 'object') return null;
  const ref = typeof row.reference === 'string' && row.reference.trim() ? row.reference.trim() : null;
  const pid = typeof row.patientId === 'string' && row.patientId.trim() ? row.patientId.trim() : null;
  if (ref) return { reference: ref, patientId: pid || ref.split('/').pop() || ref, display: row.display ?? null };
  if (pid) return { reference: `Patient/${pid}`, patientId: pid, display: row.display ?? null };
  return null;
}
