import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { requireAdminBearer } from '@/lib/adminApiAuth';
import { upsertDischargeMedications } from '@/lib/medications/dischargeSync';

const DB_FILE = 'medications.json';

function authorize(request) {
  const syncSecret = process.env.MEDICATIONS_DISCHARGE_SYNC_SECRET?.trim();
  const auth = request.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  const token = m?.[1]?.trim();
  if (syncSecret && token === syncSecret) {
    return null;
  }
  return requireAdminBearer(request);
}

/**
 * Server-to-server idempotent discharge med upsert (EHR / ADT middleware).
 * POST { patientId, medications: [{ externalId?, name, dosage?, frequency?, status?, startDate?, endDate?, prescribedBy?, notes? }] }
 * Auth: Bearer MEDICATIONS_DISCHARGE_SYNC_SECRET or ADMIN_API_KEY.
 */
export async function POST(request) {
  const denied = authorize(request);
  if (denied) return denied;

  try {
    const body = await request.json().catch(() => ({}));
    const patientId = typeof body.patientId === 'string' ? body.patientId.trim() : '';
    const incoming = body.medications;
    if (!patientId) {
      return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    }
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return NextResponse.json({ error: 'medications array required' }, { status: 400 });
    }
    for (const row of incoming) {
      if (!row || !String(row.externalId || '').trim() || !String(row.name || '').trim()) {
        return NextResponse.json(
          { error: 'Each medication needs non-empty externalId and name' },
          { status: 400 }
        );
      }
    }

    let medications = await readDB(DB_FILE);
    if (!Array.isArray(medications)) medications = [];

    const next = upsertDischargeMedications(medications, patientId, incoming, { generateId });
    await writeDB(DB_FILE, next);

    const count = incoming.length;
    return NextResponse.json({ ok: true, patientId, upserted: count });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: e?.message || 'sync failed' }, { status: 500 });
  }
}
