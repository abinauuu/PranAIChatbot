#!/usr/bin/env node
/**
 * Staging checklist: print integration env readiness from process.env.
 * Loads `.env` when present (does not override existing env).
 *
 * Usage:
 *   node scripts/verify-integrations.mjs
 *   node scripts/verify-integrations.mjs --json
 *   node scripts/verify-integrations.mjs --strict   # exit 1 if live modes lack required secrets
 *   node scripts/verify-integrations.mjs --go-live  # production checklist (secrets + terms + DB)
 *   BASE_URL=https://staging.example HEALTH_CHECK_SECRET=… node scripts/verify-integrations.mjs --probe
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config as dotenvConfig } from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const envPath = resolve(root, '.env');
if (existsSync(envPath)) {
  dotenvConfig({ path: envPath, quiet: true });
}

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

function summarize() {
  const insuranceLive = String(process.env.INSURANCE_PROVIDER || '').toLowerCase() === 'live';
  const paymentsLive = String(process.env.PAYMENTS_MODE || '').toLowerCase() === 'live';
  const psp = (process.env.PAYMENTS_PSP || 'razorpay').toLowerCase();
  const razorpayKeys = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
  const stripeKeys = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  const eligibilityUrl = Boolean(process.env.INSURANCE_ELIGIBILITY_URL?.trim());
  const twilioCore = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim()
  );

  const issues = [];
  if (insuranceLive && !eligibilityUrl) {
    issues.push('INSURANCE_PROVIDER=live requires INSURANCE_ELIGIBILITY_URL');
  }
  if (paymentsLive) {
    if (psp === 'stripe' && !stripeKeys) issues.push('PAYMENTS_MODE=live with stripe needs STRIPE_SECRET_KEY');
    if (psp === 'razorpay' && !razorpayKeys)
      issues.push('PAYMENTS_MODE=live with razorpay needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET');
  }

  const nextauthSecret = Boolean(process.env.NEXTAUTH_SECRET?.trim());
  const databaseUrl = Boolean(process.env.DATABASE_URL?.trim());
  const docKey = Boolean(process.env.DOCUMENT_ENCRYPTION_KEY?.trim());
  const terms = String(process.env.TERMS_VERSION || '').trim();
  const pubTerms = String(process.env.NEXT_PUBLIC_TERMS_VERSION || '').trim();
  const termsMatch = terms && pubTerms && terms === pubTerms;

  return {
    insuranceLive,
    paymentsLive,
    psp,
    insurance: { eligibilityUrl, coverageUrl: Boolean(process.env.INSURANCE_COVERAGE_URL?.trim()) },
    payments: { razorpayKeys, stripeKeys },
    ehr: { hospitalCount: parseEhrHospitalCount() },
    email: {
      smtp: Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()),
    },
    twilio: {
      account: twilioCore,
      smsFrom: Boolean(process.env.TWILIO_FROM_NUMBER?.trim()),
      whatsappFrom: Boolean(process.env.TWILIO_WHATSAPP_FROM?.trim()),
    },
    cron: { secret: Boolean(process.env.CRON_SECRET?.trim()) },
    goLive: {
      nextauthSecret,
      databaseUrl,
      documentEncryptionKey: docKey,
      termsVersion: terms || null,
      nextPublicTermsVersion: pubTerms || null,
      termsVersionsMatch: termsMatch,
    },
    issues,
  };
}

function printHuman(s) {
  console.log('Integration verification (from environment)\n');
  console.log(`Insurance live: ${s.insuranceLive}  eligibility URL: ${s.insurance.eligibilityUrl}  coverage URL: ${s.insurance.coverageUrl}`);
  console.log(
    `Payments live: ${s.paymentsLive}  PSP: ${s.psp}  Razorpay keys: ${s.payments.razorpayKeys}  Stripe key: ${s.payments.stripeKeys}`
  );
  console.log(`EHR hospitals (EHR_HOSPITALS_JSON): ${s.ehr.hospitalCount}`);
  console.log(`SMTP (SMTP_USER/PASS): ${s.email.smtp}`);
  console.log(
    `Twilio account: ${s.twilio.account}  SMS from: ${s.twilio.smsFrom}  WhatsApp from: ${s.twilio.whatsappFrom}`
  );
  console.log(`CRON_SECRET: ${s.cron.secret}`);
  if (s.issues.length) {
    console.log('\nStrict issues:');
    for (const i of s.issues) console.log(`  - ${i}`);
  } else {
    console.log('\nStrict mode: no blocking issues detected for declared live modes.');
  }
  console.log('\nFor remote JSON with integration flags, set HEALTH_CHECK_SECRET and run with --probe BASE_URL (see docs/STAGING_INTEGRATIONS.md).');
}

function printGoLive(s) {
  const g = s.goLive;
  console.log('Production go-live checklist (environment)\n');
  console.log(`NEXTAUTH_SECRET: ${g.nextauthSecret}`);
  console.log(`DATABASE_URL: ${g.databaseUrl}`);
  console.log(`DOCUMENT_ENCRYPTION_KEY: ${g.documentEncryptionKey}`);
  console.log(
    `TERMS_VERSION / NEXT_PUBLIC_TERMS_VERSION match: ${g.termsVersionsMatch} (${g.termsVersion || 'unset'} / ${g.nextPublicTermsVersion || 'unset'})`
  );
  console.log(`CRON_SECRET (reminders + EHR warm): ${s.cron.secret}`);
  console.log(`ADMIN_API_KEY (staff portal API): ${Boolean(process.env.ADMIN_API_KEY?.trim())}`);
  console.log(
    `Discharge med middleware: MEDICATIONS_DISCHARGE_SYNC_SECRET or use ADMIN_API_KEY on POST /api/medications/discharge-sync`
  );
  console.log(
    `Lab ingest worker: LAB_REPORT_INGEST_SECRET or ADMIN_API_KEY on POST /api/lab-reports/ingest`
  );
  console.log('\nHuman / process: BAA with vendors, security review, clinical copy sign-off, webhook URLs in Razorpay/Stripe/Twilio dashboards.');
}

async function probeRemote() {
  const base = (process.env.BASE_URL || '').replace(/\/$/, '');
  const secret = process.env.HEALTH_CHECK_SECRET?.trim();
  if (!base || !secret) {
    console.error('probe requires BASE_URL and HEALTH_CHECK_SECRET in the environment.');
    process.exit(1);
  }
  const url = `${base}/api/health`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${secret}` } });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    console.error('Non-JSON health response:', res.status, text.slice(0, 200));
    process.exit(1);
  }
  console.log(JSON.stringify(json, null, 2));
  if (!json.integrations) {
    console.error('\nNo integrations object — is HEALTH_CHECK_SECRET correct and NODE_ENV not forcing minimal health?');
    process.exit(1);
  }
}

const args = process.argv.slice(2);
const jsonOut = args.includes('--json');
const strict = args.includes('--strict');
const probe = args.includes('--probe');
const goLive = args.includes('--go-live');

async function main() {
  if (probe) {
    await probeRemote();
    return;
  }

  const s = summarize();
  if (jsonOut) {
    console.log(JSON.stringify(s, null, 2));
  } else if (goLive) {
    printGoLive(s);
    printHuman(s);
  } else {
    printHuman(s);
  }

  if (strict && s.issues.length) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
