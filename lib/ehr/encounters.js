import { pickHospital, fhirFetch } from '@/lib/ehr/fhirClient';
import { getHospitalCapabilities } from '@/lib/ehr/hospitalCapabilities';

/**
 * @param {string} hospitalId
 * @param {string} patientRef e.g. Patient/123
 */
export async function listEncountersForPatient(hospitalId, patientRef) {
  const caps = getHospitalCapabilities(hospitalId);
  if (!caps.Encounter) return { encounters: [], skipped: true, reason: 'encounter_disabled' };

  const hosp = pickHospital(hospitalId);
  if (!hosp || !patientRef) return { encounters: [], error: hosp ? null : 'unknown_hospital' };

  const ref = encodeURIComponent(patientRef);
  try {
    const bundle = await fhirFetch(hosp, `/Encounter?patient=${ref}&_count=20&_sort=-date`);
    const encounters = (bundle?.entry || [])
      .map((e) => e.resource)
      .filter((r) => r?.resourceType === 'Encounter')
      .map((r) => ({
        id: r.id ? String(r.id) : null,
        status: r.status || null,
        class: r.class?.code || r.class?.display || null,
        periodStart: r.period?.start || null,
        periodEnd: r.period?.end || null,
        type: Array.isArray(r.type) && r.type[0]?.text ? r.type[0].text : null,
      }))
      .filter((x) => x.id);
    return { encounters, error: null };
  } catch (e) {
    return { encounters: [], error: e?.message || 'fhir_failed', status: e?.status };
  }
}
