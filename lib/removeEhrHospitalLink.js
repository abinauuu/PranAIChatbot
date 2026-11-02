/**
 * Return a shallow-cloned preferences object with one hospital removed from
 * `ehr.patientRefsByHospital`. Does not mutate the input.
 *
 * @param {unknown} preferences
 * @param {string} hospitalId
 * @returns {{ changed: boolean, preferences: Record<string, unknown> | null }}
 */
export function removeEhrHospitalLinkFromPreferences(preferences, hospitalId) {
  const hid = String(hospitalId || '').trim();
  if (!hid) return { changed: false, preferences: null };

  const base =
    preferences && typeof preferences === 'object' && !Array.isArray(preferences)
      ? /** @type {Record<string, unknown>} */ ({ ...preferences })
      : {};

  const prevEhr = base.ehr;
  const ehr =
    prevEhr && typeof prevEhr === 'object' && !Array.isArray(prevEhr)
      ? /** @type {Record<string, unknown>} */ ({ ...prevEhr })
      : {};

  const prevRefs = ehr.patientRefsByHospital;
  const refs =
    prevRefs && typeof prevRefs === 'object' && !Array.isArray(prevRefs)
      ? /** @type {Record<string, unknown>} */ ({ ...prevRefs })
      : {};

  if (!Object.prototype.hasOwnProperty.call(refs, hid)) {
    return { changed: false, preferences: base };
  }

  delete refs[hid];
  ehr.patientRefsByHospital = refs;
  base.ehr = ehr;
  return { changed: true, preferences: base };
}
