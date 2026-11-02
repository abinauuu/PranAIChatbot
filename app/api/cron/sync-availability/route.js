import { NextResponse } from 'next/server';
import { getConfiguredHospitals, getEhrHospitalConfigSummary } from '@/lib/ehr/fhirClient';
import { listProviders, listSlots, EHR_CACHE_TTL } from '@/lib/ehr/availability';
import { cacheStats } from '@/lib/ehr/cache';

/**
 * Warms provider + slot caches for today (or `?date=`). Part of pull+cache architecture — tune
 * `EHR_CACHE_SLOTS_MS` vs how often you call this route for fresher reads. Schedule via your host
 * (e.g. external cron) if you want warm caches; not required for on-demand reads. Issues GET
 * with `Authorization: Bearer $CRON_SECRET`. Other hosts may use POST the same way.
 */

async function runSync(request) {
  const auth = request.headers.get('authorization');
  const secret = process.env.CRON_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || new Date().toISOString().slice(0, 10);

  const hospitals = getConfiguredHospitals();
  if (!hospitals.length) {
    return NextResponse.json({ ok: true, warmed: 0, hospitals: 0, note: 'No EHR_HOSPITALS_JSON configured' });
  }

  let warmed = 0;
  const perHospital = [];
  for (const h of hospitals) {
    try {
      const { providers } = await listProviders({ hospitalId: h.id, specialty: null });
      let slotsWarmed = 0;
      for (const p of providers.slice(0, 50)) {
        const { slots } = await listSlots({ hospitalId: h.id, providerId: p.id, date });
        if (Array.isArray(slots)) slotsWarmed += 1;
      }
      warmed += slotsWarmed;
      perHospital.push({ hospitalId: h.id, providers: providers.length, slotsWarmed });
      if (process.env.NODE_ENV !== 'production') {
        console.info('[cron/sync-availability]', h.id, 'slotsWarmed', slotsWarmed, 'date', date);
      }
    } catch (e) {
      perHospital.push({ hospitalId: h.id, error: e?.message || 'sync_failed' });
    }
  }

  return NextResponse.json({
    ok: true,
    date,
    hospitals: hospitals.length,
    ehrConfig: getEhrHospitalConfigSummary(),
    cacheTtl: EHR_CACHE_TTL,
    cacheStats: cacheStats(),
    warmed,
    perHospital,
  });
}

export async function GET(request) {
  return runSync(request);
}

export async function POST(request) {
  return runSync(request);
}

