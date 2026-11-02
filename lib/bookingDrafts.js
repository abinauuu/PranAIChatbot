import { readDB, writeDB, generateId } from '@/lib/db';

const FILE = 'booking_drafts.json';

/**
 * @param {{ patientId?: string|null, doctorName: string, slot: string, urgency?: string, hospitalId?: string|null, providerId?: string|null }} p
 */
export async function createBookingDraft(p) {
  const rows = await readDB(FILE);
  const list = Array.isArray(rows) ? rows : [];
  const id = generateId();
  const row = {
    id,
    patientId: p.patientId || null,
    doctorName: String(p.doctorName || '').trim(),
    slot: String(p.slot || '').trim(),
    urgency: String(p.urgency || 'routine').toLowerCase(),
    hospitalId: p.hospitalId ? String(p.hospitalId).trim() : null,
    providerId: p.providerId ? String(p.providerId).trim() : null,
    createdAt: new Date().toISOString(),
  };
  list.push(row);
  await writeDB(FILE, list);
  return row;
}
