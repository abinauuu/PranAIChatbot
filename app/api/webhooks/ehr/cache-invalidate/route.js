import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import {
  invalidateEhrCachesForHospital,
  invalidateEhrProviderCachesForHospital,
} from '@/lib/ehr/availability';
import {
  invalidateEhrSlotCachesForHospital,
  invalidateEhrSlotCachesScoped,
} from '@/lib/ehr/slotCache';
import { recordEhrWebhook } from '@/lib/ehr/ehrWebhookMetrics';

const recentIds = new Map();
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function pruneIdempotency() {
  const now = Date.now();
  for (const [k, t] of recentIds) {
    if (now - t > IDEMPOTENCY_TTL_MS) recentIds.delete(k);
  }
}

/**
 * Partner / hospital hook: bearer secret clears EHR cache for a hospital (and optionally scoped slots).
 * POST body: { "hospitalId": "...", "providerId"?: "...", "date"?: "YYYY-MM-DD" }
 * Header: optional `Idempotency-Key` — replays within 24h return the same summary without re-deleting.
 */
export async function POST(request) {
  const secret = process.env.EHR_CACHE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: 'EHR_CACHE_WEBHOOK_SECRET not configured' }, { status: 503 });
  }

  const auth = request.headers.get('authorization') || '';
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const hospitalId = body?.hospitalId;
  if (!hospitalId || typeof hospitalId !== 'string') {
    return NextResponse.json({ error: 'hospitalId required' }, { status: 400 });
  }

  const hid = hospitalId.trim();
  const providerId = typeof body?.providerId === 'string' ? body.providerId.trim() : '';
  const date = typeof body?.date === 'string' ? body.date.trim() : '';
  const forceWide =
    body?.forceHospitalWide === true ||
    String(body?.invalidateScope || '').toLowerCase() === 'hospital_wide';

  const correlationId =
    request.headers.get('x-correlation-id')?.trim() || request.headers.get('x-request-id')?.trim() || randomUUID();

  const idem = request.headers.get('idempotency-key')?.trim();
  const idemKey = idem ? `${idem}:${hid}:${providerId}:${date}` : '';
  pruneIdempotency();
  if (idemKey && recentIds.has(idemKey)) {
    return NextResponse.json({
      ok: true,
      hospitalId: hid,
      idempotentReplay: true,
      correlationId,
    });
  }

  if (!forceWide && providerId) {
    const scoped = await invalidateEhrSlotCachesScoped({
      hospitalId: hid,
      providerId,
      date: date || undefined,
    });
    const providerDel = invalidateEhrProviderCachesForHospital(hid);
    recordEhrWebhook('cache_invalidate', { correlationId, hospitalId: hid });
    if (idemKey) recentIds.set(idemKey, Date.now());
    return NextResponse.json({
      ok: true,
      hospitalId: hid,
      mode: 'scoped_slots_and_providers',
      correlationId,
      scopedSlotDeletes: scoped.deleted,
      providerCacheKeysDeleted: providerDel.deleted,
    });
  }

  if (!forceWide && date && !providerId) {
    const slotRes = await invalidateEhrSlotCachesForHospital(hid);
    const providerDel = invalidateEhrProviderCachesForHospital(hid);
    recordEhrWebhook('cache_invalidate', { correlationId, hospitalId: hid });
    if (idemKey) recentIds.set(idemKey, Date.now());
    return NextResponse.json({
      ok: true,
      hospitalId: hid,
      mode: 'hospital_slots_and_providers',
      correlationId,
      slotInvalidation: slotRes,
      providerCacheKeysDeleted: providerDel.deleted,
    });
  }

  const { deleted, deletedRedis } = await invalidateEhrCachesForHospital(hid);
  recordEhrWebhook('cache_invalidate', { correlationId, hospitalId: hid });
  if (idemKey) recentIds.set(idemKey, Date.now());
  return NextResponse.json({
    ok: true,
    hospitalId: hid,
    mode: 'hospital_wide',
    correlationId,
    deleted,
    deletedRedis,
  });
}
