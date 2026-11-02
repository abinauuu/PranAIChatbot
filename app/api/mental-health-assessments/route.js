import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';
import { prisma } from '@/lib/prisma';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';
import {
  scoreMentalHealthAssessment,
  normalizeMentalHealthAssessmentType,
} from '@/lib/mentalHealth/scoring';

const LEGACY_DB_FILE = 'mental_health_assessments.json';

function mapPrismaRow(r) {
  return {
    id: r.id,
    patientId: r.patientId,
    type: r.type,
    score: r.score,
    level: r.level,
    severity: r.severity,
    answers: r.answers ?? undefined,
    date: r.recordedAt.toISOString(),
  };
}

function mapLegacyRow(a) {
  return {
    id: a.id,
    patientId: a.patientId,
    type: a.type,
    score: a.score,
    level: a.level,
    severity: a.severity,
    answers: a.answers,
    date: a.date,
  };
}

export async function GET(req) {
  try {
    const patientId = new URL(req.url).searchParams.get('patientId');
    if (!patientId) return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    const [fromDb, legacy] = await Promise.all([
      prisma.mentalHealthAssessment.findMany({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        take: 500,
      }),
      (async () => {
        try {
          const raw = await readDB(LEGACY_DB_FILE);
          if (!Array.isArray(raw)) return [];
          return raw.filter((a) => a.patientId === patientId).map(mapLegacyRow);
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
    console.error('Error fetching mental health assessments:', error);
    return NextResponse.json({ error: 'Failed to fetch assessments' }, { status: 500 });
  }
}

// POST: Save new assessment
export async function POST(req) {
  try {
    const body = await req.json();
    const { patientId, type, score, answers } = body;

    if (!patientId || !type) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const normalizedType = normalizeMentalHealthAssessmentType(type);
    if (!normalizedType) {
      return NextResponse.json({ error: 'Invalid assessment type' }, { status: 400 });
    }
    const gw = await guardWritePatient(patientId);
    if (gw.error) return gw.error;

    const computed = scoreMentalHealthAssessment(normalizedType, answers, score);
    if (!computed) {
      return NextResponse.json(
        { error: 'Provide answers array (PHQ-9: 9 items, GAD-7: 7) or a numeric score' },
        { status: 400 }
      );
    }

    const answersJson =
      answers === undefined || answers === null
        ? undefined
        : typeof answers === 'object'
          ? answers
          : null;

    const row = await prisma.mentalHealthAssessment.create({
      data: {
        patientId,
        type: normalizedType,
        score: computed.score,
        level: computed.level,
        severity: computed.severity,
        answers: answersJson === undefined ? undefined : answersJson,
      },
    });

    return NextResponse.json(mapPrismaRow(row), { status: 201 });
  } catch (error) {
    console.error('Error saving mental health assessment:', error);
    return NextResponse.json({ error: 'Failed to save assessment' }, { status: 500 });
  }
}
