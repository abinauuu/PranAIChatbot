/**
 * Helpers for patient mood check-in series (wellness logging, not clinical scores).
 */

/** @param {string} iso */
export function startOfLocalDay(iso) {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * @param {{ date: string }[]} entries sorted desc preferred
 * @param {Date} dayStart start of calendar day in local TZ
 */
export function hasEntryOnLocalDay(entries, dayStart) {
  const end = new Date(dayStart);
  end.setDate(end.getDate() + 1);
  const startMs = dayStart.getTime();
  const endMs = end.getTime();
  return entries.some((e) => {
    const t = new Date(e.date).getTime();
    return t >= startMs && t < endMs;
  });
}

/**
 * @param {{ date: string, mood?: number, stress?: number }[]} entries
 * @param {Date} rangeStart inclusive
 * @param {Date} rangeEnd exclusive
 */
export function filterEntriesByLocalDayRange(entries, rangeStart, rangeEnd) {
  const startMs = rangeStart.getTime();
  const endMs = rangeEnd.getTime();
  return entries.filter((e) => {
    const t = new Date(e.date).getTime();
    return t >= startMs && t < endMs;
  });
}

/**
 * One point per local calendar day: last entry that day wins (chronological).
 * @param {{ date: string, mood?: number, stress?: number }[]} entriesInRange
 * @returns {{ dayKey: string, mood: number, stress?: number, date: string }[]}
 */
export function dailyLastPoints(entriesInRange) {
  const byDay = new Map();
  const sorted = [...entriesInRange].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  for (const e of sorted) {
    const d = new Date(e.date);
    const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    byDay.set(dayKey, {
      dayKey,
      mood: e.mood,
      stress: e.stress,
      date: e.date,
    });
  }
  return Array.from(byDay.values()).sort((a, b) => a.dayKey.localeCompare(b.dayKey));
}
