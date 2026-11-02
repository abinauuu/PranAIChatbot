import { prisma } from '@/lib/prisma';
import { summarizeVitalsRows } from '@/lib/vitals/summarizeVitalsRows';

/**
 * @param {string} name
 * @param {Record<string, unknown>} _args
 * @param {{ patientId?: string|null }} ctx
 */
export async function executeClinicalTool(name, _args, { patientId } = {}) {
  if (!patientId) {
    return { error: 'not_authenticated', message: 'Sign in to use health tools.' };
  }
  if (name === 'fetch_latest_vitals') {
    const rows = await prisma.vitalReading.findMany({
      where: { patientId: String(patientId) },
      orderBy: { recordedAt: 'desc' },
      take: 40,
    });
    const normalized = rows.map((r) => ({
      id: r.id,
      type: r.type,
      value: r.value,
      unit: r.unit,
      date: r.recordedAt.toISOString(),
    }));
    const summary = summarizeVitalsRows(normalized);
    return {
      ok: true,
      latestByType: summary.latestByType,
      recent: summary.recent.slice(0, 8),
      alerts: summary.alerts,
    };
  }
  return { error: 'unknown_tool', name };
}
