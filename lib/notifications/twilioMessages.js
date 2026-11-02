/**
 * Twilio Programmable Messaging (SMS + WhatsApp prefixes). Supports optional Content API templates.
 * Env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER / TWILIO_WHATSAPP_FROM.
 * Template: pass contentSid + contentVariables (map of string keys, often "1","2",… per template).
 */

function twilioBasicAuth() {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!sid || !token) return null;
  return { auth: `Basic ${Buffer.from(`${sid}:${token}`, 'utf8').toString('base64')}`, sid };
}

/**
 * @param {{
 *   to: string,
 *   from: string,
 *   body?: string|null,
 *   contentSid?: string|null,
 *   contentVariables?: Record<string, string>|null,
 * }} opts
 * @returns {Promise<{ ok: boolean, sid?: string, error?: string, status: number }>}
 */
export async function twilioPostMessage({ to, from, body, contentSid, contentVariables }) {
  const cfg = twilioBasicAuth();
  if (!cfg || !from || !to) {
    return { ok: false, error: 'twilio_not_configured', status: 0 };
  }

  const params = new URLSearchParams();
  params.set('To', to);
  params.set('From', from);

  const sid = contentSid?.trim();
  if (sid) {
    params.set('ContentSid', sid);
    if (contentVariables && Object.keys(contentVariables).length > 0) {
      params.set('ContentVariables', JSON.stringify(contentVariables));
    }
  } else {
    const b = typeof body === 'string' ? body.trim() : '';
    if (!b) return { ok: false, error: 'missing_body_or_content_sid', status: 0 };
    params.set('Body', b);
  }

  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${cfg.sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: cfg.auth,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: typeof json.message === 'string' ? json.message : `twilio_${res.status}`,
      status: res.status,
    };
  }
  return { ok: true, sid: json.sid, status: res.status };
}
