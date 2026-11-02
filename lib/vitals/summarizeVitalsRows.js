import { getVitalStatus } from '@/lib/vitalsThresholds';

/**
 * Latest row per vital type (by date), plus recent history and threshold alerts.
 * @param {Array<Record<string, unknown>>} rows
 */
export function summarizeVitalsRows(rows) {
  const sorted = [...rows].sort(
    (a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0)
  );
  const latestByType = {};
  for (const r of sorted) {
    const ty = r.type;
    if (!ty || latestByType[ty]) continue;
    latestByType[ty] = {
      type: ty,
      value: r.value,
      unit: r.unit || null,
      date: r.date || r.createdAt || null,
      ...getVitalStatus(ty, r.value),
    };
  }

  const alerts = [];
  for (const v of Object.values(latestByType)) {
    if (v.status === 'high' || v.status === 'low') {
      alerts.push({
        type: v.type,
        value: v.value,
        status: v.status,
        label: v.label,
        date: v.date,
        message: `${v.type}: ${v.value} (${v.label})`,
      });
    }
  }

  return {
    latestByType,
    recent: sorted.slice(0, 15).map((r) => ({
      id: r.id,
      type: r.type,
      value: r.value,
      unit: r.unit || null,
      date: r.date || r.createdAt || null,
      ...getVitalStatus(r.type, r.value),
    })),
    alerts,
  };
}
