/**
 * Stripe PaymentIntents via REST (no SDK). Live: STRIPE_SECRET_KEY, webhook: STRIPE_WEBHOOK_SECRET.
 */

import crypto from 'crypto';

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

function authHeader() {
  const k = process.env.STRIPE_SECRET_KEY?.trim();
  if (!k) return null;
  return `Bearer ${k}`;
}

/**
 * @param {{ amountMinorUnits: number, currency?: string, metadata?: Record<string, string> }} opts
 */
export async function stripeCreatePaymentIntent({ amountMinorUnits, currency = 'USD', metadata = {} } = {}) {
  const auth = authHeader();
  if (!auth) throw new Error('STRIPE_SECRET_KEY required for Stripe');

  const body = new URLSearchParams();
  body.set('amount', String(amountMinorUnits));
  body.set('currency', currency.toLowerCase());
  body.set('automatic_payment_methods[enabled]', 'true');
  for (const [k, v] of Object.entries(metadata)) {
    if (v === undefined || v === null) continue;
    body.set(`metadata[${k}]`, String(v).slice(0, 500));
  }

  const res = await fetch('https://api.stripe.com/v1/payment_intents', {
    method: 'POST',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || `Stripe PI create failed (${res.status})`);
  }
  return {
    id: json.id,
    clientSecret: json.client_secret,
    currency: json.currency,
    status: json.status,
  };
}

/**
 * @param {string} paymentIntentId
 */
export async function stripeRetrievePaymentIntent(paymentIntentId) {
  const auth = authHeader();
  if (!auth) throw new Error('STRIPE_SECRET_KEY required for Stripe');
  const id = String(paymentIntentId || '').trim();
  const res = await fetch(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(id)}`, {
    headers: { Authorization: auth },
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || `Stripe PI retrieve failed (${res.status})`);
  }
  return json;
}

/**
 * Stripe-Signature: t=timestamp,v1=signature (may repeat v1).
 */
export function verifyStripeWebhookSignature(rawBody, signatureHeader, secret) {
  const sig = String(signatureHeader || '').trim();
  const sec = String(secret || '').trim();
  if (!sig || !sec || !rawBody) return false;

  let timestamp;
  const signatures = [];
  for (const part of sig.split(',')) {
    const [k, v] = part.split('=').map((s) => s.trim());
    if (k === 't') timestamp = v;
    if (k === 'v1' && v) signatures.push(v);
  }
  if (!timestamp || signatures.length === 0) return false;

  const ageSec = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(ageSec) || ageSec > 300) return false;

  const signedPayload = `${timestamp}.${rawBody}`;
  const expectedHex = crypto.createHmac('sha256', sec).update(signedPayload, 'utf8').digest('hex');
  try {
    const expBuf = Buffer.from(expectedHex, 'hex');
    return signatures.some((s) => {
      try {
        const sigBuf = Buffer.from(String(s), 'hex');
        return expBuf.length === sigBuf.length && crypto.timingSafeEqual(expBuf, sigBuf);
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}
