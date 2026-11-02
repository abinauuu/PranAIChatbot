import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';
import { diffMedicationLists } from '@/lib/medications/reconciliationDiff';

/**
 * POST { patientId, leftSnapshotId, rightSnapshotId, persist?: boolean }
 * Returns deterministic diff; optional MedicationReconciliationSession row.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const patientId = typeof body.patientId === 'string' ? body.patientId.trim() : '';
  const leftId = typeof body.leftSnapshotId === 'string' ? body.leftSnapshotId.trim() : '';
  const rightId = typeof body.rightSnapshotId === 'string' ? body.rightSnapshotId.trim() : '';
  if (!patientId || !leftId || !rightId || leftId === rightId) {
    return NextResponse.json(
      { error: 'patientId, leftSnapshotId, rightSnapshotId required (distinct)' },
      { status: 400 }
    );
  }

  const g = await guardWritePatient(patientId);
  if (g.error) return g.error;

  const [left, right] = await Promise.all([
    prisma.medicationListSnapshot.findFirst({
      where: { id: leftId, patientId },
    }),
    prisma.medicationListSnapshot.findFirst({
      where: { id: rightId, patientId },
    }),
  ]);

  if (!left || !right) {
    return NextResponse.json({ error: 'Snapshot not found for patient' }, { status: 404 });
  }

  const leftItems = Array.isArray(left.items) ? left.items : [];
  const rightItems = Array.isArray(right.items) ? right.items : [];
  const diff = diffMedicationLists(leftItems, rightItems);

  let sessionId = null;
  if (body.persist === true) {
    const sess = await prisma.medicationReconciliationSession.create({
      data: {
        patientId,
        snapshotBeforeId: leftId,
        snapshotAfterId: rightId,
        diff,
        status: 'computed',
      },
      select: { id: true },
    });
    sessionId = sess.id;
  }

  return NextResponse.json({
    ok: true,
    left: { id: left.id, source: left.source, capturedAt: left.capturedAt },
    right: { id: right.id, source: right.source, capturedAt: right.capturedAt },
    diff,
    sessionId,
  });
}

/** GET ?patientId= — recent reconciliation sessions */
export async function GET(request) {
  const patientId = new URL(request.url).searchParams.get('patientId')?.trim();
  const g = await guardReadPatientData(patientId);
  if (g.error) return g.error;

  const rows = await prisma.medicationReconciliationSession.findMany({
    where: { patientId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: {
      id: true,
      snapshotBeforeId: true,
      snapshotAfterId: true,
      status: true,
      createdAt: true,
      diff: true,
    },
  });

  return NextResponse.json({ sessions: rows });
}

const SESSION_STATUS = new Set(['draft', 'computed', 'patient_acknowledged']);

/**
 * PATCH { patientId, sessionId, status }
 * Patient-only (guardWritePatient). Moves reconciliation workflow forward.
 */
export async function PATCH(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const patientId = typeof body.patientId === 'string' ? body.patientId.trim() : '';
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const status = typeof body.status === 'string' ? body.status.trim() : '';

  if (!patientId || !sessionId || !SESSION_STATUS.has(status)) {
    return NextResponse.json(
      { error: 'patientId, sessionId, and valid status required' },
      { status: 400 }
    );
  }

  const g = await guardWritePatient(patientId);
  if (g.error) return g.error;

  const existing = await prisma.medicationReconciliationSession.findFirst({
    where: { id: sessionId, patientId },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const row = await prisma.medicationReconciliationSession.update({
    where: { id: sessionId },
    data: { status },
    select: { id: true, status: true, updatedAt: true },
  });

  return NextResponse.json({ ok: true, session: row });
}
