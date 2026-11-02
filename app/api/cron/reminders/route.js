import { NextResponse } from 'next/server';
import { loadAppointments, replaceAllAppointments } from '@/lib/appointments/appointmentStore';
import { resolvePatientContact, wantsEmailReminder } from '@/lib/patientContact';
import { resolveWhatsAppTo } from '@/lib/notifications/resolveWhatsAppTo';
import { REMINDER_MAX_FAILURES } from '@/lib/reminderEmail';
import { dispatchAppointmentReminders } from '@/lib/notifications/channels';
import { isAppointmentReminderEligible } from '@/lib/reminderEligibility';

export async function POST(request) {
  const auth = request.headers.get('authorization');
  const secret = process.env.CRON_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let appointments = await loadAppointments();
  if (!Array.isArray(appointments)) appointments = [];

  const now = Date.now();

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const errors = [];

  for (let i = 0; i < appointments.length; i++) {
    const a = appointments[i];
    if (a.reminderSentAt || !a.slot) continue;
    const failures = Number(a.reminderFailureCount || 0);
    if (failures >= REMINDER_MAX_FAILURES) {
      skipped++;
      continue;
    }

    if (!isAppointmentReminderEligible(now, a.slot, a.reminderAt)) continue;

    const contact = await resolvePatientContact(a.patientId);
    if (!contact) {
      skipped++;
      continue;
    }
    const n = contact.preferences?.notifications || {};
    const canEmail = contact.email && wantsEmailReminder(contact.preferences);
    const canSms = contact.mobile && n.sms;
    const canWa = resolveWhatsAppTo(contact) && n.whatsapp;
    if (!canEmail && !canSms && !canWa) {
      skipped++;
      continue;
    }

    try {
      const results = await dispatchAppointmentReminders(contact, {
        patientName: contact.name || a.patientName,
        doctorName: a.doctorName,
        slot: a.slot,
        hospitalName: a.hospitalName || null,
      });
      const anyOk = results.some((r) => r.ok);
      const allSkipped = results.length > 0 && results.every((r) => r.skipped);
      if (anyOk) {
        appointments[i] = {
          ...a,
          reminderSentAt: new Date().toISOString(),
          reminderFailureCount: 0,
          lastReminderError: null,
          lastReminderAttemptAt: new Date().toISOString(),
        };
        sent++;
      } else if (allSkipped) {
        skipped++;
      } else {
        const msg = results.map((r) => r.error || r.reason).filter(Boolean).join('; ') || 'send_failed';
        failed++;
        errors.push({ appointmentId: a.id, error: msg });
        appointments[i] = {
          ...a,
          reminderFailureCount: failures + 1,
          lastReminderError: msg,
          lastReminderAttemptAt: new Date().toISOString(),
        };
      }
    } catch (e) {
      const msg = e?.message || 'send_failed';
      console.error('reminder dispatch', e);
      failed++;
      errors.push({ appointmentId: a.id, error: msg });
      appointments[i] = {
        ...a,
        reminderFailureCount: failures + 1,
        lastReminderError: msg,
        lastReminderAttemptAt: new Date().toISOString(),
      };
    }
  }

  await replaceAllAppointments(appointments);
  return NextResponse.json({
    ok: true,
    sent,
    skipped,
    failed,
    errors: errors.slice(0, 20),
    maxFailures: REMINDER_MAX_FAILURES,
  });
}
