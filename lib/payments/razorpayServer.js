import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Server-side Razorpay (India): orders for checkout + payment signature verification.
 * Docs: https://razorpay.com/docs/api/orders
 */

function basicAuthHeader() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;
  const token = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
  return `Basic ${token}`;
}

export function razorpayConfigured() {
  return Boolean(basicAuthHeader());
}

export async function razorpayCreateOrder({ amountMinorUnits, currency = 'INR', receipt, notes } = {}) {
  const auth = basicAuthHeader();
  if (!auth) throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET required for live payments');

  const amount = Number(amountMinorUnits);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Invalid amount');

  const body = {
    amount,
    currency: String(currency || 'INR').toUpperCase(),
    receipt: receipt || `rcpt_${Date.now()}`,
    payment_capture: 1,
    notes: notes && typeof notes === 'object' ? notes : {},
  };

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.description || json?.message || `Razorpay order failed (${res.status})`);
  }

  return {
    orderId: json.id,
    amount: json.amount,
    currency: json.currency,
    receipt: json.receipt,
    status: json.status,
  };
}

export function verifyRazorpayPaymentSignature(orderId, paymentId, signature) {
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret || !orderId || !paymentId || !signature) return false;
  const body = `${orderId}|${paymentId}`;
  const expected = createHmac('sha256', secret).update(body).digest('hex');
  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(signature), 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Webhook body HMAC (Razorpay X-Razorpay-Signature). */
export function verifyRazorpayWebhookSignature(rawBody, signatureHeader) {
  const whSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!whSecret || !rawBody || !signatureHeader) return false;
  const expected = createHmac('sha256', whSecret).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(signatureHeader), 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
