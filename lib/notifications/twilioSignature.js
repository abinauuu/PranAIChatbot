import crypto from 'crypto';

/**
 * Validate Twilio webhook `X-Twilio-Signature` (POST form body).
 * @param {string} authToken TWILIO_AUTH_TOKEN
 * @param {string} signature header value
 * @param {string} fullUrl public URL Twilio posted to (must match console config; use TWILIO_WEBHOOK_PUBLIC_URL + path if behind proxies)
 * @param {Record<string, string>} params form fields
 */
export function validateTwilioWebhookSignature(authToken, signature, fullUrl, params) {
  if (!authToken || !signature || !fullUrl) return false;
  const keys = Object.keys(params).sort();
  const sorted = keys.reduce((acc, k) => acc + k + (params[k] ?? ''), '');
  const data = fullUrl + sorted;
  const hmac = crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
  try {
    return crypto.timingSafeEqual(Buffer.from(hmac, 'utf8'), Buffer.from(String(signature), 'utf8'));
  } catch {
    return false;
  }
}
