/**
 * Shared date/time display for patient history (timeline + detail).
 * Appointments store `slot` like "2026-03-27 | 09:00" while sort/display used `createdAt` — use scheduled time when parseable.
 */

export function parseAppointmentSlotToDate(slot) {
  const s = String(slot || '').trim();
  const pipeDateTime = s.match(/^(\d{4}-\d{2}-\d{2})\s*\|\s*(\d{1,2}):(\d{2})/);
  if (pipeDateTime) {
    const [, ymd, hh, mm] = pipeDateTime;
    const d = new Date(`${ymd}T${String(hh).padStart(2, '0')}:${mm}:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parts = s.split('|').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 1) {
    const left = parts[0];
    const fromIso = new Date(left);
    if (!Number.isNaN(fromIso.getTime())) return fromIso;
  }
  return null;
}

export function formatHistoryDate(dateObj) {
  return new Date(dateObj).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatHistoryTime(dateObj) {
  return new Date(dateObj).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatHistoryDateTime(dateObj) {
  return `${formatHistoryDate(dateObj)} at ${formatHistoryTime(dateObj)}`;
}

/** Pretty-print stored appointment slot for detail panel (matches timeline date style). */
export function formatSlotForDisplay(slot) {
  const d = parseAppointmentSlotToDate(slot);
  if (d) return formatHistoryDateTime(d);
  const s = String(slot || '').trim();
  return s || '—';
}
