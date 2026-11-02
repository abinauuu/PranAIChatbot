import { NextResponse } from 'next/server';
import { verifyRazorpayWebhookSignature } from '@/lib/payments/razorpayServer';
import { logComplianceEvent } from '@/lib/auditLog';

/**
 * Razorpay webhook: verify HMAC, log payment events (no card/PHI in payload handling).
 * Configure URL in Razorpay dashboard; set RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(request) {
  const sig = request.headers.get('x-razorpay-signature');
  const raw = await request.text();

  if (!verifyRazorpayWebhookSignature(raw, sig)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const event = payload?.event || 'unknown';
  logComplianceEvent({
    category: 'api',
    action: 'payment_webhook',
    meta: { event, entity: payload?.payload?.payment?.entity?.id ? 'payment' : 'other' },
  });

  return NextResponse.json({ received: true });
}
