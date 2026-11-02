import { NextResponse } from 'next/server';
import { verifyStripeWebhookSignature } from '@/lib/payments/stripeServer';
import { logComplianceEvent } from '@/lib/auditLog';

/**
 * Stripe webhook: verify signing secret, log events (no PAN/PHI in handler).
 * Dashboard: https://dashboard.stripe.com/webhooks — set STRIPE_WEBHOOK_SECRET.
 */
export async function POST(request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: 'STRIPE_WEBHOOK_SECRET not configured' }, { status: 503 });
  }

  const sig = request.headers.get('stripe-signature');
  const raw = await request.text();

  if (!verifyStripeWebhookSignature(raw, sig, secret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const type = payload?.type || 'unknown';
  const pi = payload?.data?.object;
  logComplianceEvent({
    category: 'api',
    action: 'payment_webhook',
    meta: {
      psp: 'stripe',
      type,
      paymentIntent: pi?.object === 'payment_intent' ? pi.id : null,
    },
  });

  return NextResponse.json({ received: true });
}
