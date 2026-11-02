import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { prisma } from '@/lib/prisma';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';

const PREOP_PATH = path.join(process.cwd(), 'data', 'pathways', 'preop_templates.json');

/** GET ?patientId=&pathwayType=&pathwayKey= */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get('patientId')?.trim();
  const pathwayType = searchParams.get('pathwayType')?.trim();
  const pathwayKey = searchParams.get('pathwayKey')?.trim();
  if (!patientId || !pathwayType || !pathwayKey) {
    return NextResponse.json({ error: 'patientId, pathwayType, pathwayKey required' }, { status: 400 });
  }
  const g = await guardReadPatientData(patientId);
  if (g.error) return g.error;

  const row = await prisma.patientPathwayProgress.findUnique({
    where: {
      patientId_pathwayType_pathwayKey: { patientId, pathwayType, pathwayKey },
    },
  });

  let template = null;
  if (pathwayType === 'preop') {
    try {
      const raw = await readFile(PREOP_PATH, 'utf8');
      const all = JSON.parse(raw);
      template = all[pathwayKey] || all.default || null;
    } catch {
      template = null;
    }
  }

  return NextResponse.json({
    progress: row?.progress || { checkedIds: [] },
    template,
  });
}

/** POST { patientId, pathwayType, pathwayKey, progress } */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const patientId = typeof body.patientId === 'string' ? body.patientId.trim() : '';
  const pathwayType = typeof body.pathwayType === 'string' ? body.pathwayType.trim() : '';
  const pathwayKey = typeof body.pathwayKey === 'string' ? body.pathwayKey.trim() : '';
  const progress = body.progress && typeof body.progress === 'object' ? body.progress : null;
  if (!patientId || !pathwayType || !pathwayKey || !progress) {
    return NextResponse.json({ error: 'patientId, pathwayType, pathwayKey, progress required' }, { status: 400 });
  }

  const g = await guardWritePatient(patientId);
  if (g.error) return g.error;

  const row = await prisma.patientPathwayProgress.upsert({
    where: {
      patientId_pathwayType_pathwayKey: { patientId, pathwayType, pathwayKey },
    },
    create: { patientId, pathwayType, pathwayKey, progress },
    update: { progress },
  });

  return NextResponse.json({ ok: true, updatedAt: row.updatedAt });
}
