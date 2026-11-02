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
import { parseFhirSubscriptionBody } from '@/lib/ehr/subscriptionWebhook';
import { recordEhrWebhook } from '@/lib/ehr/ehrWebhookMetrics';

/**
 * FHIR R4 Subscription / notification-channel receiver. Bearer: EHR_FHIR_SUBSCRIPTION_SECRET.
 * Accepts: `{ hospitalId }`, Parameters resource shape, or Bundle with SubscriptionStatus.
 * Optional: EHR_SUBSCRIPTION_HOSPITAL_MAP_JSON={"<subscriptionId>":"<hospitalId>"}
 */
export async function POST(request) {
  const secret = process.env.EHR_FHIR_SUBSCRIPTION_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: 'EHR_FHIR_SUBSCRIPTION_SECRET not configured' }, { status: 503 });
  }

  const auth = request.headers.get('authorization') || '';
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const headerHospital = request.headers.get('x-hospital-id')?.trim() || null;
  const correlationId =
    request.headers.get('x-correlation-id')?.trim() || request.headers.get('x-request-id')?.trim() || randomUUID();

  let subscriptionMap = null;
  try {
    subscriptionMap = JSON.parse(process.env.EHR_SUBSCRIPTION_HOSPITAL_MAP_JSON || '{}');
  } catch {
    subscriptionMap = {};
  }

  const body = await request.json().catch(() => ({}));
  const parsed = parseFhirSubscriptionBody(body, { subscriptionMap });
  const hospitalId = headerHospital || parsed.hospitalId || (typeof body?.hospitalId === 'string' ? body.hospitalId : null);

  if (!hospitalId || typeof hospitalId !== 'string') {
    return NextResponse.json(
      {
        error:
          'Could not resolve hospitalId. Send JSON { hospitalId }, Parameters with hospitalId, map EHR_SUBSCRIPTION_HOSPITAL_MAP_JSON, or X-Hospital-Id header.',
        hint: { subscriptionId: parsed.subscriptionId },
      },
      { status: 400 }
    );
  }

  const hid = hospitalId.trim();
  const forceWide =
    body?.forceHospitalWide === true ||
    String(body?.invalidateScope || '').toLowerCase() === 'hospital_wide';

  if (!forceWide && parsed.providerId) {
    const scoped = await invalidateEhrSlotCachesScoped({
      hospitalId: hid,
      providerId: parsed.providerId,
      date: parsed.date || undefined,
    });
    const providerDel = invalidateEhrProviderCachesForHospital(hid);
    recordEhrWebhook('fhir_subscription', { correlationId, hospitalId: hid });
    return NextResponse.json({
      ok: true,
      hospitalId: hid,
      mode: 'scoped_slots_and_providers',
      correlationId,
      subscriptionId: parsed.subscriptionId,
      scopedSlotDeletes: scoped.deleted,
      providerCacheKeysDeleted: providerDel.deleted,
    });
  }

  if (!forceWide && parsed.date && !parsed.providerId) {
    const slotRes = await invalidateEhrSlotCachesForHospital(hid);
    const providerDel = invalidateEhrProviderCachesForHospital(hid);
    recordEhrWebhook('fhir_subscription', { correlationId, hospitalId: hid });
    return NextResponse.json({
      ok: true,
      hospitalId: hid,
      mode: 'hospital_slots_and_providers',
      correlationId,
      subscriptionId: parsed.subscriptionId,
      slotInvalidation: slotRes,
      providerCacheKeysDeleted: providerDel.deleted,
    });
  }

  const { deleted, deletedRedis } = await invalidateEhrCachesForHospital(hid);
  recordEhrWebhook('fhir_subscription', { correlationId, hospitalId: hid });
  return NextResponse.json({
    ok: true,
    hospitalId: hid,
    mode: 'hospital_wide',
    correlationId,
    subscriptionId: parsed.subscriptionId,
    invalidated: { deleted, deletedRedis },
  });
}
