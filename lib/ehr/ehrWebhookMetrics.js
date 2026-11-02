/**
 * In-process EHR webhook + slot-cache observability (resets on cold start).
 * For multi-instance deploys, aggregate via logs or external metrics.
 */

let slotCacheHits = 0;
let slotCacheMisses = 0;
let lastCacheInvalidateWebhookAt = null;
let lastFhirSubscriptionWebhookAt = null;
let lastWebhookCorrelationId = null;
let webhookEventCount = 0;

export function recordSlotCacheHit() {
  slotCacheHits += 1;
}

export function recordSlotCacheMiss() {
  slotCacheMisses += 1;
}

/**
 * @param {'cache_invalidate'|'fhir_subscription'} kind
 * @param {{ correlationId?: string|null, hospitalId?: string|null }} [meta]
 */
export function recordEhrWebhook(kind, meta = {}) {
  webhookEventCount += 1;
  const now = new Date().toISOString();
  if (kind === 'cache_invalidate') lastCacheInvalidateWebhookAt = now;
  else if (kind === 'fhir_subscription') lastFhirSubscriptionWebhookAt = now;
  if (meta.correlationId) lastWebhookCorrelationId = String(meta.correlationId);
  if (process.env.EHR_WEBHOOK_DEBUG_LOG === '1') {
    console.info(
      '[ehr_webhook]',
      JSON.stringify({
        kind,
        at: now,
        hospitalId: meta.hospitalId || null,
        correlationId: meta.correlationId || null,
      })
    );
  }
}

export function getEhrWebhookMetricsSnapshot() {
  const total = slotCacheHits + slotCacheMisses;
  const hitRate = total > 0 ? Math.round((slotCacheHits / total) * 1000) / 1000 : null;
  return {
    slotCacheHits,
    slotCacheMisses,
    slotCacheHitRateApprox: hitRate,
    lastCacheInvalidateWebhookAt,
    lastFhirSubscriptionWebhookAt,
    lastWebhookCorrelationId,
    webhookEventCountSinceBoot: webhookEventCount,
  };
}

/** @internal testing */
export function resetEhrWebhookMetricsForTests() {
  slotCacheHits = 0;
  slotCacheMisses = 0;
  lastCacheInvalidateWebhookAt = null;
  lastFhirSubscriptionWebhookAt = null;
  lastWebhookCorrelationId = null;
  webhookEventCount = 0;
}
