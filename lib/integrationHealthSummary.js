/**
 * Non-secret integration readiness flags for staging checks and authorized /api/health.
 */

import { EHR_CACHE_TTL } from '@/lib/ehr/availability';

function parseEhrHospitalCount() {
  try {
    const raw = process.env.EHR_HOSPITALS_JSON?.trim();
    if (!raw) return 0;
    const a = JSON.parse(raw);
    return Array.isArray(a) ? a.length : 0;
  } catch {
    return 0;
  }
}

/**
 * @returns {object} Boolean flags only — no URLs, keys, or PHI.
 */
export function getIntegrationHealthSummary() {
  const insuranceLive = String(process.env.INSURANCE_PROVIDER || '').toLowerCase() === 'live';
  const paymentsLive = String(process.env.PAYMENTS_MODE || '').toLowerCase() === 'live';
  const psp = (process.env.PAYMENTS_PSP || 'razorpay').toLowerCase();

  const razorpayKeys = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
  const stripeKeys = Boolean(process.env.STRIPE_SECRET_KEY?.trim());

  const insuranceEligibilityUrl = Boolean(process.env.INSURANCE_ELIGIBILITY_URL?.trim());
  const insuranceCoverageUrl = Boolean(process.env.INSURANCE_COVERAGE_URL?.trim());

  const twilioCore = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim()
  );
  const twilioSmsFrom = Boolean(process.env.TWILIO_FROM_NUMBER?.trim());
  const twilioWaFrom = Boolean(process.env.TWILIO_WHATSAPP_FROM?.trim());

  const ehrHospitalCount = parseEhrHospitalCount();
  const ehrPoll = Number(process.env.NEXT_PUBLIC_EHR_SLOTS_POLL_MS);
  const ehrWebhookInvalidate = Boolean(process.env.EHR_CACHE_WEBHOOK_SECRET?.trim());
  const ehrWebhookSubscription = Boolean(process.env.EHR_FHIR_SUBSCRIPTION_SECRET?.trim());

  const paymentsReady =
    !paymentsLive ||
    (psp === 'stripe' ? stripeKeys : psp === 'razorpay' ? razorpayKeys : false);

  return {
    insurance: {
      modeLive: insuranceLive,
      eligibilityEndpoint: insuranceEligibilityUrl,
      coverageEndpoint: insuranceCoverageUrl,
      ready: !insuranceLive || insuranceEligibilityUrl,
    },
    payments: {
      modeLive: paymentsLive,
      psp,
      razorpayKeys,
      stripeKeys,
      ready: paymentsReady,
    },
    ehr: {
      hospitalCount: ehrHospitalCount,
      configured: ehrHospitalCount > 0,
      slotCacheRedis: Boolean(
        process.env.EHR_SLOT_CACHE_UPSTASH_REST_URL?.trim() &&
          process.env.EHR_SLOT_CACHE_UPSTASH_TOKEN?.trim()
      ),
      cacheTtlMs: { ...EHR_CACHE_TTL },
      slotsClientPollMs:
        Number.isFinite(ehrPoll) && ehrPoll > 0 ? ehrPoll : null,
      cacheInvalidateWebhook: ehrWebhookInvalidate,
      fhirSubscriptionWebhook: ehrWebhookSubscription,
    },
    email: {
      smtpConfigured: Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()),
    },
    twilio: {
      accountConfigured: twilioCore,
      smsReady: twilioCore && twilioSmsFrom,
      whatsappReady: twilioCore && twilioWaFrom,
    },
    cron: {
      secretConfigured: Boolean(process.env.CRON_SECRET?.trim()),
    },
  };
}
