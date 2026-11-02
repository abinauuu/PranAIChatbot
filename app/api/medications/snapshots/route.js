import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';

const SOURCES = new Set(['ehr', 'discharge', 'patient_reported', 'home_merge']);

/** GET ?patientId= */
export async function GET(request) {
  const patientId = new URL(request.url).searchParams.get('patientId')?.trim();
  const g = await guardReadPatientData(patientId);
  if (g.error) return g.error;

  const rows = await prisma.medicationListSnapshot.findMany({
    where: { patientId },
    orderBy: { capturedAt: 'desc' },
    take: 40,
    select: {
      id: true,
      source: true,
      label: true,
      capturedAt: true,
      items: true,
    },
  });

  return NextResponse.json({ snapshots: rows });
}

/**
 * POST { patientId, source, items, label? }
 * items: array of medication-like objects
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const patientId = typeof body.patientId === 'string' ? body.patientId.trim() : '';
  const source = typeof body.source === 'string' ? body.source.trim() : '';
  const items = body.items;
  if (!patientId || !SOURCES.has(source) || !Array.isArray(items)) {
    return NextResponse.json(
      { error: 'patientId, source (ehr|discharge|patient_reported|home_merge), items[] required' },
      { status: 400 }
    );
  }

  const g = await guardWritePatient(patientId);
  if (g.error) return g.error;

  const label = typeof body.label === 'string' ? body.label.slice(0, 200) : null;

  const row = await prisma.medicationListSnapshot.create({
    data: {
      patientId,
      source,
      items,
      label,
    },
    select: { id: true, source: true, label: true, capturedAt: true },
  });

  return NextResponse.json({ ok: true, snapshot: row });
}
