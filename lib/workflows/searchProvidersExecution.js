import { getConfiguredHospitals } from '@/lib/ehr/fhirClient';
import { listProviders } from '@/lib/ehr/availability';
import { listPublicDoctorsBySpecialtyAndLocation } from '@/lib/patientDoctors';
import { normalizeSpecialtySlug } from '@/lib/specialtySlug';

/** Max FHIR hospitals scanned per search_providers call (matches EHR_MAX_HOSPITALS cap). */
export const SEARCH_PROVIDERS_MAX_HOSPITALS = 5;
/** Max combined EHR provider rows returned. */
export const SEARCH_PROVIDERS_MAX_EHR = 25;
/** Max directory rows. */
export const SEARCH_PROVIDERS_MAX_DIRECTORY = 25;

/**
 * Match user "city" text against hospital name, city, or region (substring, case-insensitive).
 * @param {Array<{ id: string; name: string; city?: string | null; region?: string | null }>} hospitals
 * @param {string} locationQuery
 */
export function filterHospitalsByLocationQuery(hospitals, locationQuery) {
  const q = String(locationQuery || '').trim().toLowerCase();
  if (!q) return hospitals;
  return hospitals.filter((h) => {
    const name = String(h.name || '').toLowerCase();
    const city = String(h.city || '').toLowerCase();
    const region = String(h.region || '').toLowerCase();
    return name.includes(q) || city.includes(q) || region.includes(q);
  });
}

/**
 * FHIR specialty query string: slug "cardiologist" → "cardiologist" for PractitionerRole search.
 * @param {string} raw
 */
function specialtyForFhirSearch(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/-/g, ' ');
}

/**
 * @param {Record<string, unknown>} args
 * @param {{ prisma: import('@prisma/client').PrismaClient }} ctx
 */
export async function runSearchProviders(args, ctx) {
  const prisma = ctx.prisma;
  const specialtyRaw = String(args.specialty || '').trim();
  if (!specialtyRaw) {
    return {
      ok: false,
      error: 'specialty is required (e.g. cardiologist or Cardiology)',
    };
  }

  const hospitalIdArg = args.hospitalId != null ? String(args.hospitalId).trim() : '';
  const locationQuery = String(args.locationQuery || '').trim();
  const source = String(args.source || 'auto').toLowerCase();

  if (!['auto', 'ehr', 'directory'].includes(source)) {
    return { ok: false, error: 'source must be auto, ehr, or directory' };
  }

  const slug = normalizeSpecialtySlug(specialtyRaw);
  const fhirSpec = specialtyForFhirSearch(specialtyRaw.includes('-') ? specialtyRaw : slug);

  /** @type {Array<object>} */
  const ehrRows = [];
  /** @type {Array<object>} */
  const directoryRows = [];
  let needsDisambiguation = false;
  /** @type {Array<{ id: string; name: string; city: string | null; region: string | null }>} */
  let hospitalsForDisambiguation = [];

  const runDirectory = source === 'auto' || source === 'directory';
  const runEhr = source === 'auto' || source === 'ehr';

  if (runDirectory && prisma) {
    try {
      const docs = await listPublicDoctorsBySpecialtyAndLocation(prisma, {
        specialtySlug: slug,
        locationSubstring: locationQuery,
        limit: SEARCH_PROVIDERS_MAX_DIRECTORY,
      });
      for (const d of docs) {
        directoryRows.push({
          source: 'directory',
          id: d.id,
          name: d.name,
          specialtySlug: d.specialtySlug,
          hospital: d.hospital,
          location: d.location,
          specialization: d.specialization,
        });
      }
    } catch (e) {
      directoryRows.push({
        source: 'directory',
        error: e?.message || 'directory_query_failed',
      });
    }
  }

  if (runEhr) {
    let hospitals = getConfiguredHospitals().map((h) => ({
      id: h.id,
      name: h.name,
      city: h.city || null,
      region: h.region || null,
    }));

    if (hospitalIdArg) {
      hospitals = hospitals.filter((h) => h.id === hospitalIdArg);
    } else if (locationQuery) {
      const matched = filterHospitalsByLocationQuery(hospitals, locationQuery);
      if (matched.length === 0) {
        needsDisambiguation = true;
        hospitalsForDisambiguation = hospitals.slice(0, SEARCH_PROVIDERS_MAX_HOSPITALS);
      } else {
        hospitals = matched;
      }
    }

    if (!needsDisambiguation) {
      const maxH = Math.min(SEARCH_PROVIDERS_MAX_HOSPITALS, hospitals.length);
      for (let i = 0; i < maxH && ehrRows.length < SEARCH_PROVIDERS_MAX_EHR; i++) {
        const h = hospitals[i];
        try {
          const { providers } = await listProviders({
            hospitalId: h.id,
            specialty: fhirSpec,
            bypassCache: false,
          });
          const slice = (providers || []).slice(0, SEARCH_PROVIDERS_MAX_EHR);
          for (const p of slice) {
            ehrRows.push({
              source: 'ehr',
              hospitalId: h.id,
              hospitalName: h.name,
              providerId: p.id,
              practitionerId: p.practitionerId ?? null,
              name: p.name,
              specialty: p.specialty,
            });
            if (ehrRows.length >= SEARCH_PROVIDERS_MAX_EHR) break;
          }
        } catch (e) {
          ehrRows.push({
            source: 'ehr',
            hospitalId: h.id,
            hospitalName: h.name,
            error: e?.message || 'ehr_provider_fetch_failed',
          });
        }
      }
    }
  }

  return {
    ok: true,
    specialtySlug: slug,
    needsDisambiguation,
    hospitals: hospitalsForDisambiguation,
    ehrProviders: ehrRows,
    directoryProviders: directoryRows,
  };
}
