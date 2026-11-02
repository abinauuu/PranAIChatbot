import { getConfiguredHospitals } from '@/lib/ehr/fhirClient';

const DEFAULT_CAPABILITIES = {
  Slot: true,
  Schedule: true,
  PractitionerRole: true,
  MedicationStatement: true,
  DiagnosticReport: true,
  Observation: true,
  Encounter: true,
  Condition: true,
  AllergyIntolerance: true,
  Immunization: true,
};

/**
 * Per-hospital FHIR feature flags from EHR_HOSPITALS_JSON[].capabilities
 * @param {string} hospitalId
 */
export function getHospitalCapabilities(hospitalId) {
  const hid = String(hospitalId || '').trim();
  const h = getConfiguredHospitals().find((x) => x.id === hid);
  const cap = h?.capabilities && typeof h.capabilities === 'object' ? h.capabilities : {};
  return { ...DEFAULT_CAPABILITIES, ...cap };
}
