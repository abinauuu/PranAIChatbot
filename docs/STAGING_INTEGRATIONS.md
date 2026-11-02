# Staging: integrations checklist

Use this after deploying to a staging host with **non-production** or production-equivalent env. Nothing here stores PHI; it validates configuration only.

## 1. Health and integration flags

Set `HEALTH_CHECK_SECRET` to a long random string in staging. Call:

```bash
curl -sS -H "Authorization: Bearer $HEALTH_CHECK_SECRET" \
  "https://your-staging-host/api/health" | jq .
```

Expect `integrations` with booleans for insurance, payments, EHR, email, Twilio, and cron. In production, without this header, `/api/health` returns only `{ ok, timestamp }`.

## 2. Local / CI env scan

From the repo root (loads `.env` if present):

```bash
npm run verify:integrations
npm run verify:integrations -- --json
npm run verify:integrations -- --strict
```

`--strict` exits with code 1 when `INSURANCE_PROVIDER=live` but `INSURANCE_ELIGIBILITY_URL` is missing, or when `PAYMENTS_MODE=live` but PSP keys are missing.

Remote probe (same shape as authorized health):

```bash
BASE_URL=https://your-staging-host HEALTH_CHECK_SECRET=… npm run verify:integrations -- --probe
```

## 3. Insurance (live)

| Variable | Notes |
|----------|--------|
| `INSURANCE_PROVIDER` | `live` to call your gateway |
| `INSURANCE_ELIGIBILITY_URL` | Required when live |
| `INSURANCE_COVERAGE_URL` | Optional; if unset, coverage returns `coverage_unconfigured` |
| `INSURANCE_API_KEY` | Optional `Authorization: Bearer` to your URLs |

Smoke (authenticated patient session required for real route):

```bash
curl -sS -X POST "$BASE_URL/api/insurance/verify" \
  -H "Content-Type: application/json" \
  -H "Cookie: …" \
  -d '{"memberId":"DEMO","payerId":"DEMO","dateOfService":"2026-04-01"}' | jq .
```

## 4. Payments (live)

| Variable | Notes |
|----------|--------|
| `PAYMENTS_MODE` | `live` |
| `PAYMENTS_PSP` | `razorpay` (default) or `stripe` |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, webhook URL in dashboard |
| Stripe | `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, webhook secret |

Use a PSP test mode and a small amount on the register/booking flow.

## 5. EHR / FHIR

| Variable | Notes |
|----------|--------|
| `EHR_HOSPITALS_JSON` | JSON array, **max 5** hospitals (`id`, `name`, `fhirBaseUrl`, `auth`, optional `capabilities` map to disable reads e.g. `{ "Encounter": false }`) |
| `EHR_SLOT_CACHE_*` | Optional Upstash for shared slot cache across instances |
| `CRON_SECRET` | Bearer for warming caches (see below) |

Availability is **pull-based with cache, cron warm, and optional webhook invalidation** — not a continuous push mirror of the EHR. See [README.md](../README.md#ehr-availability-multi-hospital-fhir) for architecture wording.

**Tiered slot TTL:** For `GET /api/availability/slots`, the server uses a **shorter cache TTL** when the query `date` is **today or tomorrow (UTC)** (`EHR_CACHE_SLOTS_TODAY_MS`, `EHR_CACHE_SLOTS_TOMORROW_MS`), so near-term books stay fresher without webhooks.

**Webhooks:** Send optional `X-Correlation-Id` (or `X-Request-Id`) on `cache-invalidate` and `fhir-subscription` POSTs; the JSON response echoes `correlationId` for support tracing. With `providerId` + `date`, `cache-invalidate` now clears **scoped slot keys and hospital-wide** provider/hospital caches (same pattern as the FHIR subscription handler).

**FHIR Subscription topics (typical):** Point your server’s `Subscription` at this app’s notification URL with bearer `EHR_FHIR_SUBSCRIPTION_SECRET`. Common `criteria` values to invalidate slots when schedules change: `Slot?status=free`, `Schedule?actor=PractitionerRole/<id>`, or `Appointment?status=booked` — exact expressions depend on the FHIR server. Notification bodies may be JSON `{ hospitalId, providerId?, date? }`, FHIR `Parameters`, or a `Bundle` containing `SubscriptionStatus` and optionally `Slot` (date inferred from `Slot.start`).

Authorized `/api/health` (`ehrSlotSync`) includes **process metrics**: last webhook timestamps, slot cache hit/miss counts since boot, Upstash key count (if Redis), and tiered TTL summary.

```bash
curl -sS "$BASE_URL/api/hospitals" | jq .
curl -sS "$BASE_URL/api/availability/slots?hospitalId=…&providerId=…&date=2026-04-01" | jq .
curl -sS "$BASE_URL/api/ehr/diagnostic-reports?patientId=…&hospitalId=…" -b "…session…" | jq .
curl -sS "$BASE_URL/api/ehr/encounters?patientId=…&hospitalId=…" -b "…session…" | jq .
```

Warm cache (staging):

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  "$BASE_URL/api/cron/sync-availability?date=2026-04-01" | jq .
```

## 6. Email, SMS, WhatsApp

| Channel | Variables |
|---------|-----------|
| Email | `SMTP_USER`, `SMTP_PASS` (Brevo relay host is default in code) |
| SMS / WhatsApp | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `TWILIO_WHATSAPP_FROM` |
| Templates | `TWILIO_WHATSAPP_CONTENT_SID_*` for approved WhatsApp templates |

Appointment reminders:

```bash
curl -sS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  "$BASE_URL/api/cron/reminders" | jq .
```

Ensure patient records have email/mobile and notification preferences enabled.

## 7. Web Vitals (optional RUM)

Set `NEXT_PUBLIC_WEB_VITALS_LOG_ENDPOINT=/api/metrics/vitals` and `WEB_VITALS_SERVER_LOG=1` to log Core Web Vitals JSON lines server-side for load-time analysis (metrics only, no PHI).
