import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { canAccessPatient } from '@/lib/apiAuth';
import { logComplianceEvent, auditFingerprint } from '@/lib/auditLog';
import { getVerifiedDoctor } from '@/lib/doctorCookie';

/**
 * GET ?patientId= — list handoffs (patient owner or assigned doctor).
 * POST — create handoff (verified doctor only).
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get('patientId')?.trim();
  if (!patientId) {
    return NextResponse.json({ error: 'patientId required' }, { status: 400 });
  }
  const access = await canAccessPatient(patientId);
  if (!access.ok) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const rows = await prisma.clinicalHandoff.findMany({
    where: { patientId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      fromRole: true,
      toRole: true,
      encounterContext: true,
      summaryStructured: true,
      freeText: true,
      authorDoctorUsername: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ handoffs: rows });
}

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
  const fromRole = typeof body.fromRole === 'string' ? body.fromRole.trim() : '';
  const toRole = typeof body.toRole === 'string' ? body.toRole.trim() : '';
  if (!patientId || !fromRole || !toRole) {
    return NextResponse.json({ error: 'patientId, fromRole, toRole required' }, { status: 400 });
  }

  const access = await canAccessPatient(patientId);
  if (!access.ok || !access.asDoctor) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const encounterContext =
    typeof body.encounterContext === 'string' ? body.encounterContext.slice(0, 8000) : null;
  const freeText = typeof body.freeText === 'string' ? body.freeText.slice(0, 16000) : null;
  let summaryStructured = null;
  if (body.summaryStructured != null && typeof body.summaryStructured === 'object') {
    summaryStructured = body.summaryStructured;
  }

  const row = await prisma.clinicalHandoff.create({
    data: {
      patientId,
      authorDoctorUsername: String(doctor.u),
      fromRole,
      toRole,
      encounterContext,
      summaryStructured,
      freeText,
    },
  });

  logComplianceEvent({
    category: 'api',
    action: 'clinical_handoff_create',
    subjectType: 'user',
    subjectId: auditFingerprint(patientId),
    meta: { handoffId: row.id, fromRole, toRole },
  });

  return NextResponse.json({
    ok: true,
    handoff: {
      id: row.id,
      patientId: row.patientId,
      fromRole: row.fromRole,
      toRole: row.toRole,
      createdAt: row.createdAt,
    },
  });
}
