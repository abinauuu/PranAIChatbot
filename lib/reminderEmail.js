/**
 * HTML email bodies for appointment reminders (cron + future SMS/WhatsApp text extraction).
 */

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildAppointmentReminderHtml({ patientName, doctorName, slot, hospitalName }) {
  const who = escapeHtml(patientName || 'there');
  const doc = escapeHtml(doctorName || 'your care team');
  const when = escapeHtml(slot || '');
  const hosp = hospitalName ? `<p><strong>Location:</strong> ${escapeHtml(hospitalName)}</p>` : '';
  return `<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a">
<p>Dear ${who},</p>
<p>This is a reminder from <strong>medbot</strong> about your upcoming appointment.</p>
<ul>
<li><strong>Provider:</strong> ${doc}</li>
<li><strong>Time:</strong> ${when}</li>
</ul>
${hosp}
<p>If you need to reschedule, contact your hospital or use the patient portal.</p>
<p style="font-size:12px;color:#64748b">This message was sent automatically. Do not reply to this email.</p>
</body></html>`;
}

export const REMINDER_EMAIL_SUBJECT = 'Appointment reminder — medbot';

export const VACCINE_DUE_EMAIL_SUBJECT = 'Vaccination reminder — medbot';

export function buildVaccinationDueReminderHtml({ patientName, vaccines, moreCount }) {
  const who = escapeHtml(patientName || 'there');
  const rows = (vaccines || [])
    .map(
      (v) =>
        `<li><strong>${escapeHtml(v.vaccineName || '')}</strong> — ${escapeHtml(String(v.doseNumber || ''))} <span style="color:#64748b">(${escapeHtml(v.status || '')})</span></li>`
    )
    .join('');
  const more =
    moreCount > 0
      ? `<p style="color:#64748b;font-size:14px">And ${moreCount} other dose(s) are also due or overdue — see your vaccinations page in medbot.</p>`
      : '';
  return `<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a">
<p>Dear ${who},</p>
<p>This is a reminder from <strong>medbot</strong>: the following routine immunizations are <strong>due or overdue</strong> based on the pediatric schedule we track for your account.</p>
<ul>${rows}</ul>
${more}
<p>Please book a vaccination visit with your pediatrician or clinic when you can.</p>
<p style="font-size:12px;color:#64748b">This message was sent automatically. Do not reply to this email.</p>
</body></html>`;
}

/** Max send attempts before we stop retrying failed deliveries */
export const REMINDER_MAX_FAILURES = 5;
