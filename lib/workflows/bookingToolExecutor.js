import { listSlots } from '@/lib/ehr/availability';
import { createBookingDraft } from '@/lib/bookingDrafts';
import { prisma } from '@/lib/prisma';
import { runSearchProviders } from '@/lib/workflows/searchProvidersExecution';

/**
 * Server-side execution for {@link ./bookingTools.js} declarations.
 * @param {string} name
 * @param {Record<string, unknown>} args
 * @param {{ patientId?: string|null }} [ctx]
 */
export async function executeBookingTool(name, args, ctx = {}) {
  const patientId = ctx.patientId ?? null;
  if (name === 'search_providers') {
    return runSearchProviders(args, { prisma });
  }

  if (name === 'list_available_slots') {
    const providerId = String(args.providerId || '').trim();
    const date = String(args.date || '').trim();
    const hospitalId = args.hospitalId != null ? String(args.hospitalId).trim() : undefined;
    if (!providerId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, error: 'providerId and date (YYYY-MM-DD) required' };
    }
    try {
      const { hospital, slots, cache } = await listSlots({
        hospitalId,
        providerId,
        date,
        bypassCache: true,
      });
      return {
        ok: true,
        hospital,
        slots: (slots || []).slice(0, 30),
        cache: cache || null,
      };
    } catch (e) {
      return { ok: false, error: e?.message || 'slot_fetch_failed' };
    }
  }

  if (name === 'create_appointment_draft') {
    const doctorName = String(args.doctorName || '').trim();
    const slot = String(args.slot || '').trim();
    const urgency = String(args.urgency || 'routine').toLowerCase();
    if (!doctorName || !slot) {
      return { ok: false, error: 'doctorName and slot required' };
    }
    const draft = await createBookingDraft({
      patientId,
      doctorName,
      slot,
      urgency: ['routine', 'urgent', 'emergency'].includes(urgency) ? urgency : 'routine',
    });
    return {
      ok: true,
      draftId: draft.id,
      message: 'Draft saved. Patient should complete booking in the app (Book appointment) and pay if required.',
    };
  }

  return { ok: false, error: `unknown_tool:${name}` };
}
