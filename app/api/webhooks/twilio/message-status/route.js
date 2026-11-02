import { NextResponse } from 'next/server';
import { validateTwilioWebhookSignature } from '@/lib/notifications/twilioSignature';

/**
 * Twilio status callback: configure Message Status Callback URL on Twilio Messaging service / number.
 * Validates signature unless TWILIO_WEBHOOK_SKIP_SIGNATURE=1 (dev only).
 * Set TWILIO_WEBHOOK_PUBLIC_URL to the exact origin + path prefix Twilio uses (e.g. https://app.example.com/api/webhooks/twilio/message-status).
 */
export async function POST(request) {
  const form = await request.formData();
  /** @type {Record<string, string>} */
  const params = {};
  for (const [k, v] of form.entries()) {
    params[k] = typeof v === 'string' ? v : String(v);
  }

  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const sig = request.headers.get('X-Twilio-Signature') || '';
  const skip = process.env.TWILIO_WEBHOOK_SKIP_SIGNATURE === '1';
  const publicBase = process.env.TWILIO_WEBHOOK_PUBLIC_URL?.trim();
  const path = new URL(request.url).pathname;
  const fullUrl = publicBase
    ? `${publicBase.replace(/\/$/, '')}${path}`
    : new URL(request.url).href;

  if (!skip && token) {
    const ok = validateTwilioWebhookSignature(token, sig, fullUrl, params);
    if (!ok) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
    }
  }

  const line = {
    messageSid: params.MessageSid || null,
    messageStatus: params.MessageStatus || null,
    to: params.To || null,
    errorCode: params.ErrorCode || null,
  };
  console.info('[twilio_message_status]', JSON.stringify(line));
  return NextResponse.json({ ok: true });
}
