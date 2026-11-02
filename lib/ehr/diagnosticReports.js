/**
 * Read DiagnosticReport / Observation (laboratory) for a linked FHIR Patient.
 */

import { pickHospital, fhirFetch } from '@/lib/ehr/fhirClient';
import { getHospitalCapabilities } from '@/lib/ehr/hospitalCapabilities';

function displayFromCodeable(concept) {
  if (!concept) return null;
  if (typeof concept.text === 'string' && concept.text.trim()) return concept.text.trim();
  const c = Array.isArray(concept.coding) ? concept.coding[0] : null;
  if (c?.display) return String(c.display);
  if (c?.code) return String(c.code);
  return null;
}

/**
 * @param {string} hospitalId
 * @param {string} patientRef e.g. Patient/123
 */
export async function listDiagnosticReportsForPatient(hospitalId, patientRef) {
  const caps = getHospitalCapabilities(hospitalId);
  if (!caps.DiagnosticReport) return { reports: [], skipped: true, reason: 'diagnostic_report_disabled' };
  const hosp = pickHospital(hospitalId);
  if (!hosp || !patientRef) return { reports: [], error: hosp ? null : 'unknown_hospital' };
  const ref = encodeURIComponent(patientRef);
  try {
    const bundle = await fhirFetch(
      hosp,
      `/DiagnosticReport?patient=${ref}&_count=25&_sort=-date`
    );
    const reports = (bundle?.entry || [])
      .map((e) => e.resource)
      .filter((r) => r?.resourceType === 'DiagnosticReport')
      .map((r) => ({
        id: r.id ? String(r.id) : null,
        status: r.status || null,
        code: displayFromCodeable(r.code),
        effectiveDateTime: r.effectiveDateTime || r.issued || null,
        conclusion: typeof r.conclusion === 'string' ? r.conclusion : null,
      }))
      .filter((x) => x.id);
    return { reports, error: null };
  } catch (e) {
    return { reports: [], error: e?.message || 'fhir_failed', status: e?.status };
  }
}

/**
 * @param {string} hospitalId
 * @param {string} patientRef
 */
export async function listLabObservationsForPatient(hospitalId, patientRef) {
  const caps = getHospitalCapabilities(hospitalId);
  if (!caps.Observation) return { observations: [], skipped: true, reason: 'observation_disabled' };
  const hosp = pickHospital(hospitalId);
  if (!hosp || !patientRef) return { observations: [], error: hosp ? null : 'unknown_hospital' };
  const ref = encodeURIComponent(patientRef);
  try {
    const bundle = await fhirFetch(
      hosp,
      `/Observation?patient=${ref}&category=laboratory&_count=40&_sort=-date`
    );
    const observations = (bundle?.entry || [])
      .map((e) => e.resource)
      .filter((r) => r?.resourceType === 'Observation')
      .map((r) => ({
        id: r.id ? String(r.id) : null,
        code: displayFromCodeable(r.code),
        value:
          r.valueQuantity != null
            ? `${r.valueQuantity.value ?? ''} ${r.valueQuantity.unit || ''}`.trim()
            : r.valueString != null
              ? String(r.valueString)
              : null,
        effectiveDateTime: r.effectiveDateTime || null,
        status: r.status || null,
      }))
      .filter((x) => x.id);
    return { observations, error: null };
  } catch (e) {
    return { observations: [], error: e?.message || 'fhir_failed', status: e?.status };
  }
}
