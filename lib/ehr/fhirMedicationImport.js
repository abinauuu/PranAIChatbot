import { pickHospital, fhirFetch } from '@/lib/ehr/fhirClient';

function medText(resource) {
  const mc = resource?.medicationCodeableConcept;
  if (mc?.text) return String(mc.text).trim();
  const coding = Array.isArray(mc?.coding) ? mc.coding[0] : null;
  if (coding?.display) return String(coding.display).trim();
  if (coding?.code) return String(coding.code).trim();
  const ref = resource?.medicationReference?.display;
  if (ref) return String(ref).trim();
  return 'Medication';
}

function dosageText(resource) {
  const dosages = resource?.dosage;
  if (!Array.isArray(dosages) || dosages.length === 0) return '';
  const d0 = dosages[0];
  if (d0?.text) return String(d0.text).trim();
  const route = d0?.route?.text || d0?.route?.coding?.[0]?.display || '';
  const timing = d0?.timing?.repeat
    ? JSON.stringify(d0.timing.repeat).slice(0, 120)
    : '';
  return [route, timing].filter(Boolean).join(' · ');
}

function statusMap(fhirStatus) {
  const s = String(fhirStatus || '').toLowerCase();
  if (s === 'completed' || s === 'stopped' || s === 'entered-in-error') return 'stopped';
  if (s === 'intended' || s === 'active' || s === 'on-hold') return 'active';
  return 'active';
}

/**
 * @param {string} hospitalId
 * @param {string} patientRef e.g. Patient/123
 * @returns {Promise<Array<{ externalId: string, name: string, dosage: string, frequency: string, status: string, notes?: string }>>}
 */
export async function fetchMedicationStatementsForPatient(hospitalId, patientRef) {
  const hospital = pickHospital(hospitalId);
  if (!hospital) {
    const err = new Error('Unknown hospital');
    err.code = 'UNKNOWN_HOSPITAL';
    throw err;
  }
  const ref = String(patientRef || '').trim();
  if (!ref) {
    const err = new Error('patientRef required');
    err.code = 'BAD_INPUT';
    throw err;
  }

  const bundle = await fhirFetch(
    hospital,
    `/MedicationStatement?patient=${encodeURIComponent(ref)}&_count=100`
  );
  const entries = Array.isArray(bundle?.entry) ? bundle.entry : [];
  const out = [];
  for (const e of entries) {
    const r = e?.resource;
    if (!r || r.resourceType !== 'MedicationStatement' || !r.id) continue;
    out.push({
      externalId: `fhir:MedicationStatement:${r.id}`,
      name: medText(r),
      dosage: dosageText(r) || '',
      frequency: '',
      status: statusMap(r.status),
      notes: r.note?.[0]?.text ? String(r.note[0].text).slice(0, 500) : undefined,
    });
  }
  return out;
}
