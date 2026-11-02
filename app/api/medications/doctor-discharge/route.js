import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { upsertDischargeMedications } from '@/lib/medications/dischargeSync';
import { getVerifiedDoctor } from '@/lib/doctorCookie';
import { canAccessPatient } from '@/lib/apiAuth';
import { prisma } from '@/lib/prisma';

const DB_FILE = 'medications.json';

/**
 * Verified doctor pushes discharge medication list for an assigned patient.
 * POST { patientId, medications: [{ externalId, name, dosage?, frequency?, status?, ... }] }
 */
export async function POST(request) {
  const doctor = await getVerifiedDoctor();
  if (!doctor?.u) {
    return NextResponse.json({ error: 'Doctor session required' }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const patientId = typeof body.patientId === 'string' ? body.patientId.trim() : '';
  const incoming = body.medications;
  if (!patientId) {
    return NextResponse.json({ error: 'patientId required' }, { status: 400 });
  }

  const access = await canAccessPatient(patientId);
  if (!access.ok || !access.asDoctor) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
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

  const snapshotItems = incoming.map((row) => ({
    externalId: String(row.externalId).trim(),
    name: String(row.name).trim(),
    dosage: row.dosage != null ? String(row.dosage) : '',
    frequency: row.frequency != null ? String(row.frequency) : '',
    status: row.status != null ? String(row.status) : 'active',
    source: 'discharge',
  }));

  const snapshot = await prisma.medicationListSnapshot.create({
    data: {
      patientId,
      source: 'discharge',
      label: `Discharge — Dr. ${String(doctor.u)} ${new Date().toISOString().slice(0, 10)}`,
      items: snapshotItems,
    },
    select: { id: true, capturedAt: true },
  });

  const session = await prisma.medicationReconciliationSession.create({
    data: {
      patientId,
      snapshotBeforeId: null,
      snapshotAfterId: snapshot.id,
      diff: null,
      status: 'draft',
    },
    select: { id: true },
  });

  return NextResponse.json({
    ok: true,
    patientId,
    upserted: incoming.length,
    snapshotId: snapshot.id,
    reconciliationSessionId: session.id,
  });
}
