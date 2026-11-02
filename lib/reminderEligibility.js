/**
 * Pure helper: whether an appointment should receive its reminder at `nowMs`.
 * If reminderAt is set and valid, fire when now >= reminderAt and before appointment start.
 * Otherwise use legacy window: appointment start within the next 24 hours.
 */
export function isAppointmentReminderEligible(nowMs, slot, reminderAtIso) {
  const datePart = String(slot || '').split('|')[0].trim();
  const apptTime = new Date(datePart).getTime();
  if (Number.isNaN(apptTime)) return false;
  if (apptTime <= nowMs) return false;

  if (reminderAtIso != null && String(reminderAtIso).trim() !== '') {
    const r = new Date(reminderAtIso).getTime();
    if (!Number.isNaN(r)) {
      return nowMs >= r && nowMs < apptTime;
    }
  }

  const day = 24 * 60 * 60 * 1000;
  return apptTime > nowMs && apptTime <= nowMs + day;
}
