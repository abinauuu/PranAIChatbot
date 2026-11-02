import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { readDB } from '@/lib/db';
import { loadAppointments } from '@/lib/appointments/appointmentStore';
import { prisma } from '@/lib/prisma';
import { summarizeVitalsRows } from '@/lib/vitals/summarizeVitalsRows';

const VITALS_FILE = 'vitals.json';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const patientId = String(session.user.id);

    let allVitals = await readDB(VITALS_FILE);
    if (!Array.isArray(allVitals)) allVitals = [];

    const [dbVitals, openCareAlerts, assessments, apptsAll] = await Promise.all([
      prisma.vitalReading.findMany({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        take: 500,
      }),
      prisma.careAlert.findMany({
        where: { patientId, resolvedAt: null },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.mentalHealthAssessment.findMany({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        take: 6,
      }),
      loadAppointments(),
    ]);

    const dbVitalsNormalized = dbVitals.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      type: r.type,
      value: r.value,
      unit: r.unit,
      date: r.recordedAt.toISOString(),
    }));

    const legacyRows = allVitals.filter((v) => String(v.patientId) === patientId);
    const rows = [...dbVitalsNormalized, ...legacyRows];
    const vitalsSummary = summarizeVitalsRows(rows);

    const appts = Array.isArray(apptsAll)
      ? apptsAll.filter(
          (a) => String(a.patientId) === patientId && a.status !== 'Cancelled' && !a.cancelledAt
        )
      : [];
    appts.sort((a, b) => new Date(b.slot || b.createdAt || 0) - new Date(a.slot || a.createdAt || 0));

    return NextResponse.json({
      patientId,
      vitals: vitalsSummary,
      openCareAlerts: openCareAlerts.map((a) => ({
        id: a.id,
        type: a.type,
        vitalType: a.vitalType,
        message: a.message,
        severity: a.severity,
        createdAt: a.createdAt,
      })),
      mentalHealthRecent: assessments.map((x) => ({
        id: x.id,
        type: x.type,
        score: x.score,
        level: x.level,
        recordedAt: x.recordedAt,
      })),
      appointmentsRecent: appts.slice(0, 8).map((a) => ({
        id: a.id,
        doctorName: a.doctorName,
        slot: a.slot,
        urgency: a.urgency,
        status: a.status,
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
