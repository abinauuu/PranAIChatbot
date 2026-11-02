import { sendEmail } from '@/lib/email';
import { sendSmsStub, sendWhatsAppStub } from '@/lib/notifications/channels';
import { canSendWhatsAppToContact } from '@/lib/notifications/whatsappEligibility';
import { resolveWhatsAppTo } from '@/lib/notifications/resolveWhatsAppTo';

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Ad-hoc patient notification (reminders use dedicated templates in channels.js).
 * @param {{ email?: string|null, mobile?: string|null, preferences?: { notifications?: { email?: boolean, sms?: boolean, whatsapp?: boolean } } } } contact
 * @param {{ subject: string, text: string, html?: string|null, forceChannels?: { email?: boolean, sms?: boolean, whatsapp?: boolean } }} payload
 */
export async function dispatchPatientNotification(contact, payload) {
  const results = [];
  const n = contact?.preferences?.notifications || {};
  const f = payload.forceChannels || {};
  const emailOn = f.email !== undefined ? f.email : n.email !== false;
  const smsOn = f.sms !== undefined ? f.sms : !!n.sms;
  const waOn = f.whatsapp !== undefined ? f.whatsapp : !!n.whatsapp;

  const html =
    payload.html ||
    `<p>${escapeHtml(payload.text).replace(/\n/g, '<br/>')}</p>`;

  if (emailOn && contact.email) {
    try {
      await sendEmail({
        to: contact.email,
        subject: payload.subject,
        html,
      });
      results.push({ channel: 'email', ok: true });
    } catch (e) {
      results.push({ channel: 'email', ok: false, error: e?.message || 'email_failed' });
    }
  }

  if (smsOn && contact.mobile) {
    results.push(await sendSmsStub({ to: contact.mobile, body: payload.text }));
  }
  const waTo = resolveWhatsAppTo(contact);
  if (waOn && waTo) {
    const wa = canSendWhatsAppToContact(contact);
    if (wa.ok) {
      const adhocSid = process.env.TWILIO_WHATSAPP_CONTENT_SID_ADHOC?.trim();
      const contentVariables = adhocSid
        ? {
            '1': String(payload.subject || '').slice(0, 200),
            '2': String(payload.text || '').slice(0, 1400),
          }
        : undefined;
      results.push(
        await sendWhatsAppStub({
          to: waTo,
          body: payload.text,
          ...(adhocSid ? { whatsappTemplate: 'adhoc', contentVariables } : {}),
        })
      );
    } else {
      results.push({
        channel: 'whatsapp',
        ok: false,
        skipped: true,
        reason: wa.reason,
      });
    }
  }

  if (results.length === 0) {
    return [{ channel: 'none', ok: false, skipped: true, reason: 'no_channels_or_recipient' }];
  }
  return results;
}
