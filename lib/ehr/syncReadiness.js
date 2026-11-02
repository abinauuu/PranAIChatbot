/**
 * Operational summary for EHR slot sync (pull + cache + invalidation).
 * Single place for health checks and staging docs — not a live EHR mirror.
 */

import { EHR_CACHE_TTL } from '@/lib/ehr/availability';
import { getEhrWebhookMetricsSnapshot } from '@/lib/ehr/ehrWebhookMetrics';
import { getEhrSlotCacheAdminInfo } from '@/lib/ehr/slotCache';

const WEBHOOK_PATHS = {
  cacheInvalidate: '/api/webhooks/ehr/cache-invalidate',
  fhirSubscription: '/api/webhooks/ehr/fhir-subscription',
};

/**
 * @returns {Promise<{ model: string, cacheTtlMs: object, tieredSlotTtl: object, invalidation: object, clientPollMs: number|null, metrics: object, slotCacheBackend: object, envHints: string[] }>}
 */
export async function getEhrSyncReadinessSummary() {
  const pollRaw = process.env.NEXT_PUBLIC_EHR_SLOTS_POLL_MS?.trim();
  const poll = Number(pollRaw);
  const clientPollMs = Number.isFinite(poll) && poll > 0 ? poll : null;

  const hints = [];
  if (!process.env.EHR_CACHE_WEBHOOK_SECRET?.trim()) {
    hints.push('Set EHR_CACHE_WEBHOOK_SECRET so hospitals can POST cache-invalidate on schedule changes.');
  }
  if (!process.env.EHR_FHIR_SUBSCRIPTION_SECRET?.trim()) {
    hints.push('Optional: EHR_FHIR_SUBSCRIPTION_SECRET for FHIR Subscription notification endpoint.');
  }
  if (!clientPollMs) {
    hints.push('Optional: NEXT_PUBLIC_EHR_SLOTS_POLL_MS for UI slot refresh interval (ms).');
  }

  const metrics = getEhrWebhookMetricsSnapshot();
  const slotCacheBackend = await getEhrSlotCacheAdminInfo();

  return {
    model: 'pull_cache_invalidate',
    cacheTtlMs: { ...EHR_CACHE_TTL },
    tieredSlotTtl: {
      note: 'Slot list TTL is min(base, today/tomorrow caps) using UTC calendar day for the query date.',
      todayMs: EHR_CACHE_TTL.slotsTodayMs,
      tomorrowMs: EHR_CACHE_TTL.slotsTomorrowMs,
      defaultSlotsMs: EHR_CACHE_TTL.slotsMs,
    },
    invalidation: {
      cacheWebhookConfigured: Boolean(process.env.EHR_CACHE_WEBHOOK_SECRET?.trim()),
      subscriptionWebhookConfigured: Boolean(process.env.EHR_FHIR_SUBSCRIPTION_SECRET?.trim()),
      paths: WEBHOOK_PATHS,
    },
    clientPollMs,
    metrics: {
      ...metrics,
      oldestSlotCacheAgeMsNote:
        'Per-key age is returned on each listSlots response as cache.ageMs when hit=true; process-wide oldest key requires Redis SCAN or external APM.',
    },
    slotCacheBackend,
    envHints: hints,
  };
}
