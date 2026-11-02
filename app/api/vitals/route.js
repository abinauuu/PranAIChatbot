import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';
import { prisma } from '@/lib/prisma';
import { buildCareAlertFromVital } from '@/lib/vitals/alertFromReading';

const LEGACY_DB_FILE = 'vitals.json';

function mapPrismaRow(r) {
  return {
    id: r.id,
    patientId: r.patientId,
    type: r.type,
    value: r.value,
    unit: r.unit || '',
    date: r.recordedAt.toISOString(),
    context: r.context || undefined,
    source: r.source,
    _from: 'db',
  };
}

function mapLegacyRow(r) {
  return {
    id: r.id,
    patientId: r.patientId,
    type: r.type,
    value: r.value,
    unit: r.unit || '',
    date: r.date || r.createdAt,
    context: r.context,
    _from: 'legacy',
  };
}

export async function GET(request) {
  try {
    const patientId = new URL(request.url).searchParams.get('patientId');
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    const [fromDb, legacy] = await Promise.all([
      prisma.vitalReading.findMany({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        take: 500,
      }),
      (async () => {
        try {
          const raw = await readDB(LEGACY_DB_FILE);
          if (Array.isArray(raw)) {
            return raw.filter((v) => v.patientId === patientId).map(mapLegacyRow);
          }
          return [];
        } catch {
          return [];
        }
      })(),
    ]);

    const merged = [...fromDb.map(mapPrismaRow), ...legacy].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    return NextResponse.json(merged);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { patientId, type, value, unit, date, context } = body;
    if (!patientId || !type || value === undefined || value === null || String(value).trim() === '') {
      return NextResponse.json({ error: 'Patient ID, type, and value are required' }, { status: 400 });
    }
    const g = await guardWritePatient(patientId);
    if (g.error) return g.error;

    const recordedAt = date ? new Date(date) : new Date();
    const ctx =
      typeof context === 'string' && context.trim() ? context.trim().slice(0, 200) : null;

    const row = await prisma.vitalReading.create({
      data: {
        patientId,
        type: String(type),
        value: String(value),
        unit: unit != null ? String(unit).slice(0, 80) : null,
        context: ctx,
        recordedAt: Number.isNaN(recordedAt.getTime()) ? new Date() : recordedAt,
        source: 'patient',
      },
    });

    const alertPayload = buildCareAlertFromVital(patientId, String(type), value);
    if (alertPayload) {
      const since = new Date(Date.now() - 6 * 60 * 60 * 1000);
      const existing = await prisma.careAlert.findFirst({
        where: {
          patientId,
          vitalType: String(type),
          resolvedAt: null,
          createdAt: { gte: since },
        },
      });
      if (!existing) {
        await prisma.careAlert.create({ data: alertPayload });
      }
    }

    return NextResponse.json(mapPrismaRow(row), { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
