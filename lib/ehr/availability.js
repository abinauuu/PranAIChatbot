/**
 * EHR availability — pull model + cache + periodic warm (not streaming / push sync).
 *
 * Read path: `listProviders` / `listSlots` call FHIR via {@link ./fhirClient}, then cache responses
 * with TTLs `EHR_CACHE_HOSPITALS_MS`, `EHR_CACHE_PROVIDERS_MS`, `EHR_CACHE_SLOTS_MS`. Slot lists are
 * stored in {@link ./slotCache} (Upstash Redis when `EHR_SLOT_CACHE_*` is set, else in-memory {@link ./cache}).
 *
 * Warm: optional scheduled hits to `/api/cron/sync-availability` (Bearer `CRON_SECRET`) prefetch
 * providers and slots so reads often hit warm cache; otherwise caches fill on demand.
 *
 * Invalidation: hospital-wide or scoped slot bust via `POST /api/webhooks/ehr/cache-invalidate`
 * (`EHR_CACHE_WEBHOOK_SECRET`). Subscription notifications may trigger cache bust via
 * `POST /api/webhooks/ehr/fhir-subscription` (`EHR_FHIR_SUBSCRIPTION_SECRET`).
 *
 * Directory booking uses static doctor rosters + local JSON (`data/db/appointments.json`), not this module.
 */
import { cacheGetMeta, cacheSet, cacheDeleteWhere, cacheDel } from './cache';
import { fhirFetch, getConfiguredHospitals, pickHospital } from './fhirClient';
import {
  ehrSlotCacheDel,
  ehrSlotCacheGetMeta,
  ehrSlotCacheSet,
  invalidateEhrSlotCachesForHospital,
} from './slotCache';
import { recordSlotCacheHit, recordSlotCacheMiss } from './ehrWebhookMetrics';

function ttlEnv(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

const TTL_HOSPITALS_MS = ttlEnv('EHR_CACHE_HOSPITALS_MS', 10 * 60 * 1000);
const TTL_PROVIDERS_MS = ttlEnv('EHR_CACHE_PROVIDERS_MS', 60 * 1000);
const TTL_SLOTS_MS = ttlEnv('EHR_CACHE_SLOTS_MS', 20 * 1000);
/** Shorter TTL for slot lists when the query day is today (UTC date) — env override. */
const TTL_SLOTS_TODAY_MS = ttlEnv('EHR_CACHE_SLOTS_TODAY_MS', 15 * 1000);
/** Shorter TTL when query day is tomorrow (UTC). */
const TTL_SLOTS_TOMORROW_MS = ttlEnv('EHR_CACHE_SLOTS_TOMORROW_MS', 30 * 1000);

function utcYmd(d) {
  return d.toISOString().slice(0, 10);
}

/**
 * Tiered slot cache TTL: near-term days stay fresher without webhook push.
 * @param {string} day YYYY-MM-DD or empty
 */
export function slotTtlMsForQueryDate(day) {
  const d = String(day || '').trim();
  if (!d) return TTL_SLOTS_MS;
  const today = utcYmd(new Date());
  const tmr = new Date();
  tmr.setUTCDate(tmr.getUTCDate() + 1);
  const tomorrow = utcYmd(tmr);
  if (d === today) return Math.min(TTL_SLOTS_MS, TTL_SLOTS_TODAY_MS);
  if (d === tomorrow) return Math.min(TTL_SLOTS_MS, TTL_SLOTS_TOMORROW_MS);
  return TTL_SLOTS_MS;
}

/** Documented TTLs for monitoring / API `cache` payloads */
export const EHR_CACHE_TTL = {
  hospitalsMs: TTL_HOSPITALS_MS,
  providersMs: TTL_PROVIDERS_MS,
  slotsMs: TTL_SLOTS_MS,
  slotsTodayMs: TTL_SLOTS_TODAY_MS,
  slotsTomorrowMs: TTL_SLOTS_TOMORROW_MS,
};

/**
 * Drop cached EHR lists for one hospital (keys use `|hospitalId|` segments from stableKey).
 * @param {string} hospitalId
 */
export async function invalidateEhrCachesForHospital(hospitalId) {
  const id = String(hospitalId || '').trim();
  if (!id) return { deleted: 0, deletedRedis: 0 };
  const needle = `|${id}|`;
  const slotRes = await invalidateEhrSlotCachesForHospital(id);
  let deleted = slotRes.deletedMemory;
  cacheDeleteWhere((k) => {
    const hit = k.startsWith('ehr:') && k.includes(needle);
    if (hit) deleted += 1;
    return hit;
  });
  return { deleted, deletedRedis: slotRes.deletedRedis };
}

/**
 * Drop in-memory provider directory cache for one hospital (all specialties). Does not touch slot caches.
 * @param {string} hospitalId
 */
export function invalidateEhrProviderCachesForHospital(hospitalId) {
  const id = String(hospitalId || '').trim();
  if (!id) return { deleted: 0 };
  const needle = `|${id}|`;
  let deleted = 0;
  cacheDeleteWhere((k) => {
    const hit = String(k).startsWith('ehr:providers|') && String(k).includes(needle);
    if (hit) deleted += 1;
    return hit;
  });
  return { deleted };
}

function stableKey(parts) {
  return parts.map((p) => (p == null ? '' : String(p))).join('|');
}

export async function listHospitals() {
  const key = 'ehr:hospitals';
  const meta = cacheGetMeta(key);
  if (meta) return meta.value;
  const hospitals = getConfiguredHospitals().map((h) => ({
    id: h.id,
    name: h.name,
    city: h.city || null,
    region: h.region || null,
  }));
  cacheSet(key, hospitals, { ttlMs: TTL_HOSPITALS_MS });
  return hospitals;
}

function normalizeSpecialty(s) {
  const v = String(s || '').trim();
  return v || null;
}

function refId(ref) {
  if (!ref) return null;
  if (typeof ref === 'string') {
    const parts = ref.split('/');
    return parts[parts.length - 1] || null;
  }
  if (ref.reference) return refId(ref.reference);
  return null;
}

function pickHumanName(resource) {
  const names = resource?.name;
  if (Array.isArray(names) && names.length > 0) {
    const n = names[0];
    const given = Array.isArray(n.given) ? n.given.join(' ') : '';
    const family = n.family || '';
    const full = `${given} ${family}`.trim();
    return full || null;
  }
  const text = resource?.text?.div || resource?.text?.text;
  return typeof text === 'string' ? text.replace(/<[^>]+>/g, '').trim() : null;
}

export async function listProviders({ hospitalId, specialty, bypassCache } = {}) {
  const hosp = pickHospital(hospitalId);
  if (!hosp) return { hospital: null, providers: [] };

  const spec = normalizeSpecialty(specialty);
  const key = stableKey(['ehr:providers', hosp.id, spec || '']);
  if (bypassCache) {
    cacheDel(key);
  } else {
    const meta = cacheGetMeta(key);
    if (meta) return { hospital: { id: hosp.id, name: hosp.name }, providers: meta.value };
  }

  // Preferred: PractitionerRole search by specialty, scoped by organization if provided.
  const specParam = spec ? `&specialty=${encodeURIComponent(spec)}` : '';
  const bundle = await fhirFetch(
    hosp,
    `/PractitionerRole?_count=100${specParam}`
  );

  const providers = (bundle?.entry || [])
    .map((e) => e.resource)
    .filter((r) => r?.resourceType === 'PractitionerRole')
    .map((r) => {
      const practitionerId = refId(r.practitioner);
      const roleId = r.id ? String(r.id) : practitionerId;
      const display =
        (r.practitioner && r.practitioner.display) ||
        (r.specialty?.[0]?.text ? String(r.specialty[0].text) : null);

      return {
        id: roleId || practitionerId || null,
        practitionerId: practitionerId || null,
        name: (r.practitioner && r.practitioner.display) || display || 'Provider',
        specialty: r.specialty?.[0]?.text || spec || null,
      };
    })
    .filter((p) => p.id);

  cacheSet(key, providers, { ttlMs: TTL_PROVIDERS_MS });
  return { hospital: { id: hosp.id, name: hosp.name }, providers };
}

export async function listSlots({ hospitalId, providerId, date, endDate, bypassCache } = {}) {
  const day = String(date || '').trim(); // YYYY-MM-DD
  const endDayRaw = String(endDate || '').trim();
  const endDay = endDayRaw && day && endDayRaw >= day ? endDayRaw : '';
  const slotTtl = endDay ? TTL_SLOTS_MS : slotTtlMsForQueryDate(day);
  const hosp = pickHospital(hospitalId);
  if (!hosp) return { hospital: null, slots: [], cache: { hit: false, ttlSlotsMs: slotTtl } };
  const pid = String(providerId || '').trim();
  if (!pid) {
    return { hospital: { id: hosp.id, name: hosp.name }, slots: [], cache: { hit: false, ttlSlotsMs: slotTtl } };
  }
  const start = day ? `${day}T00:00:00Z` : null;
  const end = day ? `${(endDay || day)}T23:59:59Z` : null;
  const dateFilter = start && end ? `&start=ge${encodeURIComponent(start)}&start=le${encodeURIComponent(end)}` : '';

  const key = stableKey(['ehr:slots', hosp.id, pid, day || '', endDay || 'day']);
  if (bypassCache) await ehrSlotCacheDel(key);
  else {
    const meta = await ehrSlotCacheGetMeta(key);
    if (meta) {
      recordSlotCacheHit();
      return {
        hospital: { id: hosp.id, name: hosp.name },
        slots: meta.value,
        cache: {
          hit: true,
          ttlSlotsMs: slotTtl,
          staleInMs: meta.staleInMs,
          ageMs: meta.ageMs,
        },
      };
    }
  }

  recordSlotCacheMiss();

  // Slot.schedule can point to Schedule; Schedule.actor can include PractitionerRole/Practitioner.
  // We accept providerId as either PractitionerRole id or Practitioner id; we search broadly via schedule.actor when possible.
  // Many servers support: Slot?schedule.actor=PractitionerRole/<id>
  const actorParam = `&schedule.actor=${encodeURIComponent(`PractitionerRole/${pid}`)}`;
  const bundle = await fhirFetch(
    hosp,
    `/Slot?_count=100&status=free${actorParam}${dateFilter}`
  ).catch(async () => {
    // Fallback: try Practitioner actor if server doesn't support PractitionerRole actor.
    const actor2 = `&schedule.actor=${encodeURIComponent(`Practitioner/${pid}`)}`;
    return await fhirFetch(hosp, `/Slot?_count=100&status=free${actor2}${dateFilter}`);
  });

  const slots = (bundle?.entry || [])
    .map((e) => e.resource)
    .filter((r) => r?.resourceType === 'Slot')
    .map((s) => {
      const startIso = s.start ? String(s.start) : null;
      const endIso = s.end ? String(s.end) : null;
      const id = s.id ? String(s.id) : null;
      const label = startIso ? new Date(startIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : null;
      return { id, start: startIso, end: endIso, label };
    })
    .filter((x) => x.id && x.start);

  await ehrSlotCacheSet(key, slots, { ttlMs: slotTtl });
  return {
    hospital: { id: hosp.id, name: hosp.name },
    slots,
    cache: { hit: false, ttlSlotsMs: slotTtl, staleInMs: slotTtl, ageMs: 0 },
  };
}

