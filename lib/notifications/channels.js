import { sendEmail } from '@/lib/email';
import {
  buildAppointmentReminderHtml,
  buildVaccinationDueReminderHtml,
  REMINDER_EMAIL_SUBJECT,
  VACCINE_DUE_EMAIL_SUBJECT,
} from '@/lib/reminderEmail';
import { twilioSendWithRetry } from '@/lib/notifications/twilioRetry';
import { twilioPostMessage } from '@/lib/notifications/twilioMessages';
import { canSendWhatsAppToContact } from '@/lib/notifications/whatsappEligibility';
import { resolveWhatsAppTo } from '@/lib/notifications/resolveWhatsAppTo';
import { normalizePhoneE164 } from '@/lib/phoneE164';

/**
 * Unified reminder dispatch. Email: SMTP/Brevo. SMS/WhatsApp: Twilio when TWILIO_* is set.
 * WhatsApp: requires preferences.whatsappOptInAt; optional Content SIDs per template kind (see .env.example).
 */

function twilioBasicAuth() {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!sid || !token) return null;
  return `Basic ${Buffer.from(`${sid}:${token}`, 'utf8').toString('base64')}`;
}

function auditDelivery(line) {
  if (process.env.NOTIFICATION_DELIVERY_AUDIT_LOG === '1') {
    console.info('[notification_delivery]', JSON.stringify(line));
  }
}

function contentSidForWhatsAppTemplate(kind) {
  if (kind === 'appointment') return process.env.TWILIO_WHATSAPP_CONTENT_SID_APPOINTMENT?.trim() || null;
  if (kind === 'vaccination') return process.env.TWILIO_WHATSAPP_CONTENT_SID_VACCINATION?.trim() || null;
  if (kind === 'adhoc') return process.env.TWILIO_WHATSAPP_CONTENT_SID_ADHOC?.trim() || null;
  return null;
}

export async function sendAppointmentReminderEmail({ to, patientName, doctorName, slot, hospitalName }) {
  if (!to) return { channel: 'email', ok: false, error: 'missing_recipient' };
  await sendEmail({
    to,
    subject: REMINDER_EMAIL_SUBJECT,
    html: buildAppointmentReminderHtml({ patientName, doctorName, slot, hospitalName }),
  });
  return { channel: 'email', ok: true };
}

export async function sendVaccinationDueReminderEmail({ to, patientName, vaccines, moreCount }) {
  if (!to) return { channel: 'email', ok: false, error: 'missing_recipient' };
  await sendEmail({
    to,
    subject: VACCINE_DUE_EMAIL_SUBJECT,
    html: buildVaccinationDueReminderHtml({ patientName, vaccines, moreCount }),
  });
  return { channel: 'email', ok: true };
}

function vaccinationDueSmsBody({ vaccines, moreCount }) {
  const names = (vaccines || []).map((v) => `${v.vaccineName} (${v.doseNumber})`).join(', ');
  const tail = moreCount > 0 ? ` +${moreCount} more` : '';
  return `medbot: Routine vaccines due or overdue: ${names}${tail}. Book a vaccination visit.`;
}

export async function sendSmsStub({ to, body }) {
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  const e164 = normalizePhoneE164(to);
  if (twilioBasicAuth() && from && e164) {
    const r = await twilioSendWithRetry(() =>
      twilioPostMessage({ to: e164, from, body: body || '' })
    );
    auditDelivery({ channel: 'sms', ok: r.ok, sid: r.sid, attempts: r.attempts, error: r.error });
    return r.ok
      ? { channel: 'sms', ok: true, attempts: r.attempts }
      : { channel: 'sms', ok: false, error: r.error, attempts: r.attempts };
  }
  if (!process.env.SMS_PROVIDER_API_KEY && !twilioBasicAuth()) {
    return { channel: 'sms', ok: false, skipped: true, reason: 'SMS_PROVIDER_API_KEY not set' };
  }
  return {
    channel: 'sms',
    ok: false,
    skipped: true,
    reason: twilioBasicAuth() ? 'TWILIO_FROM_NUMBER not set' : 'adapter_not_implemented',
  };
}

/**
 * @param {{
 *   to: string,
 *   body: string,
 *   whatsappTemplate?: 'appointment'|'vaccination'|'adhoc',
 *   contentVariables?: Record<string, string>|null,
 *   templateVars?: { patientName?: string, doctorName?: string, slot?: string, hospitalName?: string },
 * }} opts
 */
export async function sendWhatsAppStub({
  to,
  body,
  whatsappTemplate,
  contentVariables: explicitVars,
  templateVars,
} = {}) {
  const from = process.env.TWILIO_WHATSAPP_FROM?.trim();
  const e164 = normalizePhoneE164(to);
  const waTo = e164 ? `whatsapp:${e164}` : null;

  if (twilioBasicAuth() && from && waTo) {
    const contentSid = whatsappTemplate ? contentSidForWhatsAppTemplate(whatsappTemplate) : null;
    const tv = templateVars || {};
    let contentVariables = explicitVars;
    if (!contentVariables && contentSid && whatsappTemplate === 'appointment') {
      contentVariables = {
        '1': String(tv.patientName ?? ''),
        '2': String(tv.doctorName ?? ''),
        '3': String(tv.slot ?? ''),
        '4': String(tv.hospitalName ?? ''),
      };
    }

    const r = await twilioSendWithRetry(() =>
      twilioPostMessage({
        to: waTo,
        from,
        body: contentSid ? undefined : body,
        contentSid: contentSid || undefined,
        contentVariables: contentSid && contentVariables ? contentVariables : undefined,
      })
    );
    auditDelivery({
      channel: 'whatsapp',
      ok: r.ok,
      sid: r.sid,
      templateId: contentSid || null,
      attempts: r.attempts,
      error: r.error,
    });
    return r.ok
      ? { channel: 'whatsapp', ok: true, attempts: r.attempts, templateId: contentSid || undefined }
      : { channel: 'whatsapp', ok: false, error: r.error, attempts: r.attempts };
  }

  if (process.env.WHATSAPP_PROVIDER_TOKEN?.trim() && !twilioBasicAuth()) {
    return {
      channel: 'whatsapp',
      ok: false,
      skipped: true,
      reason: 'meta_whatsapp_not_configured_use_twilio',
    };
  }
  if (!twilioBasicAuth()) {
    return { channel: 'whatsapp', ok: false, skipped: true, reason: 'TWILIO_ACCOUNT_SID not set' };
  }
  return {
    channel: 'whatsapp',
    ok: false,
    skipped: true,
    reason: twilioBasicAuth() ? 'TWILIO_WHATSAPP_FROM not set' : 'adapter_not_implemented',
  };
}

export async function dispatchAppointmentReminders(contact, payload) {
  const results = [];
  const n = contact?.preferences?.notifications || {};
  if (n.email !== false && contact.email) {
    results.push(
      await sendAppointmentReminderEmail({
        to: contact.email,
        patientName: payload.patientName,
        doctorName: payload.doctorName,
        slot: payload.slot,
        hospitalName: payload.hospitalName,
      })
    );
  }
  if (n.sms && contact.mobile) {
    results.push(
      await sendSmsStub({
        to: contact.mobile,
        body: `Reminder: ${payload.doctorName} on ${payload.slot}`,
      })
    );
  }
  const waTo = resolveWhatsAppTo(contact);
  if (waTo) {
    const wa = canSendWhatsAppToContact(contact);
    if (wa.ok) {
      results.push(
        await sendWhatsAppStub({
          to: waTo,
          body: `Reminder: ${payload.doctorName} on ${payload.slot}`,
          whatsappTemplate: 'appointment',
          templateVars: {
            patientName: payload.patientName || '',
            doctorName: payload.doctorName || '',
            slot: payload.slot || '',
            hospitalName: payload.hospitalName || '',
          },
        })
      );
    } else if (n.whatsapp) {
      results.push({
        channel: 'whatsapp',
        ok: false,
        skipped: true,
        reason: wa.reason,
      });
    }
  }
  return results;
}

export async function dispatchVaccinationDueReminders(contact, payload) {
  const results = [];
  const n = contact?.preferences?.notifications || {};
  const body = vaccinationDueSmsBody({
    vaccines: payload.vaccines,
    moreCount: payload.moreCount || 0,
  });
  if (n.email !== false && contact.email) {
    results.push(
      await sendVaccinationDueReminderEmail({
        to: contact.email,
        patientName: payload.patientName,
        vaccines: payload.vaccines,
        moreCount: payload.moreCount || 0,
      })
    );
  }
  if (n.sms && contact.mobile) {
    results.push(await sendSmsStub({ to: contact.mobile, body }));
  }
  const waTo = resolveWhatsAppTo(contact);
  if (waTo) {
    const wa = canSendWhatsAppToContact(contact);
    if (wa.ok) {
      const contentSid = contentSidForWhatsAppTemplate('vaccination');
      const vnames = (payload.vaccines || []).map((v) => `${v.vaccineName} (${v.doseNumber})`).join(', ');
      const contentVariables = contentSid
        ? {
            '1': payload.patientName || '',
            '2': vnames || 'vaccines',
            '3': String(payload.moreCount || 0),
          }
        : undefined;
      results.push(
        await sendWhatsAppStub({
          to: waTo,
          body,
          whatsappTemplate: 'vaccination',
          contentVariables,
        })
      );
    } else if (n.whatsapp) {
      results.push({
        channel: 'whatsapp',
        ok: false,
        skipped: true,
        reason: wa.reason,
      });
    }
  }
  if (results.length === 0) {
    return [{ channel: 'none', ok: false, skipped: true, reason: 'no_notification_channels' }];
  }
  return results;
}
