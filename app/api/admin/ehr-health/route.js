import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';
import { requireAdminBearer } from '@/lib/adminApiAuth';
import { getConfiguredHospitals, getEhrHospitalConfigSummary } from '@/lib/ehr/fhirClient';
import { computeEhrSecurityPosture } from '@/lib/ehr/securityPosture';
import { EHR_CACHE_TTL } from '@/lib/ehr/availability';
import { cacheStats } from '@/lib/ehr/cache';
import { getEhrSlotCacheAdminInfo } from '@/lib/ehr/slotCache';

const SYNC_STATE_FILE = 'ehr_appointments_sync.json';
const METADATA_TIMEOUT_MS = 5000;

async function fetchMetadataStatus(fhirBaseUrl) {
  const base = String(fhirBaseUrl || '').replace(/\/+$/, '');
  if (!base) return { ok: false, error: 'no_base' };
  const url = `${base}/metadata`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), METADATA_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      headers: { Accept: 'application/fhir+json, application/json' },
    });
    return {
      ok: res.ok,
      status: res.status,
      url,
    };
  } catch (e) {
    return {
      ok: false,
      url,
      error: e?.name === 'AbortError' ? 'timeout' : e?.message || 'fetch_failed',
    };
  } finally {
    clearTimeout(t);
  }
}

export async function GET(request) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  try {
    const summary = getEhrHospitalConfigSummary();
    const rawHospitals = getConfiguredHospitals();
    const securityPosture = computeEhrSecurityPosture(rawHospitals);
    const hospitals = rawHospitals.map((h) => ({
      id: h.id,
      name: h.name,
      fhirBaseUrl: h.fhirBaseUrl,
      authType: h.auth?.type || h.auth?.grant_type || 'unknown',
    }));

    let syncState = null;
    try {
      syncState = await readDB(SYNC_STATE_FILE);
    } catch {
      syncState = null;
    }

    const metadataChecks = await Promise.all(
      hospitals.map(async (h) => ({
        hospitalId: h.id,
        ...(await fetchMetadataStatus(h.fhirBaseUrl)),
      }))
    );

    const slotCacheInfo = await getEhrSlotCacheAdminInfo();

    return NextResponse.json({
      ok: true,
      configSummary: summary,
      hospitals,
      securityPosture,
      ehrAppointmentsSyncState: syncState && typeof syncState === 'object' ? syncState : {},
      cacheTtl: EHR_CACHE_TTL,
      cacheStats: cacheStats(),
      slotCacheInfo,
      metadataChecks,
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
