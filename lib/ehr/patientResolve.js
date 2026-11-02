import { pickHospital, fhirFetch } from '@/lib/ehr/fhirClient';

function pickHumanName(resource) {
  const names = resource?.name;
  if (Array.isArray(names) && names.length > 0) {
    const n = names[0];
    const given = Array.isArray(n.given) ? n.given.join(' ') : '';
    const family = n.family || '';
    const full = `${given} ${family}`.trim();
    return full || null;
  }
  return null;
}

/**
 * @param {string|null|undefined} system
 * @param {string} value
 */
export function buildPatientIdentifierQueryParam(system, value) {
  const v = String(value || '').trim();
  if (!v) return null;
  const sys = system != null ? String(system).trim() : '';
  if (sys) {
    return `identifier=${encodeURIComponent(`${sys}|${v}`)}`;
  }
  return `identifier=${encodeURIComponent(v)}`;
}

/**
 * Resolve a FHIR Patient id by identifier (e.g. MRN).
 * @param {string} hospitalId
 * @param {{ identifierSystem?: string|null, identifierValue: string }} params
 * @returns {Promise<{ reference: string, id: string, display: string|null } | null>}
 */
export async function searchPatientOnEhr(hospitalId, { identifierSystem, identifierValue }) {
  const hospital = pickHospital(hospitalId);
  if (!hospital) {
    const err = new Error('Unknown hospital');
    err.code = 'UNKNOWN_HOSPITAL';
    throw err;
  }
  const param = buildPatientIdentifierQueryParam(identifierSystem, identifierValue);
  if (!param) {
    const err = new Error('identifierValue required');
    err.code = 'BAD_INPUT';
    throw err;
  }

  const bundle = await fhirFetch(hospital, `/Patient?${param}&_count=5`);
  const entries = Array.isArray(bundle?.entry) ? bundle.entry : [];
  const first = entries.find((e) => e?.resource?.resourceType === 'Patient');
  if (!first?.resource?.id) return null;

  return {
    reference: `Patient/${first.resource.id}`,
    id: String(first.resource.id),
    display: pickHumanName(first.resource),
  };
}
