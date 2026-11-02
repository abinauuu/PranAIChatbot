import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';
import { loadAppointments } from '@/lib/appointments/appointmentStore';
import { prisma } from '@/lib/prisma';
import { getVerifiedDoctor } from '@/lib/doctorCookie';
import { doctorCanAccessPatient } from '@/lib/doctorPatientAccess';
import { summarizeVitalsRows } from '@/lib/vitals/summarizeVitalsRows';

const VITALS_FILE = 'vitals.json';

function norm(s) {
  return String(s || '')
    .trim()
    .toLowerCase();
}

function appointmentMatchesDoctor(a, doctor) {
  const dn = norm(a?.doctorName);
  if (!dn) return false;
  const n = norm(doctor?.n);
  const u = norm(doctor?.u);
  const t = norm(doctor?.t);
  if (n && dn.includes(n)) return true;
  if (u && dn.includes(u)) return true;
  if (t && dn.includes(t)) return true;
  return false;
}

export async function GET() {
  try {
    const doctor = await getVerifiedDoctor();
    if (!doctor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let appts = await loadAppointments();
    if (!Array.isArray(appts)) appts = [];
    const mine = appts.filter((a) => appointmentMatchesDoctor(a, doctor));

    const byPatient = new Map();
    for (const a of mine) {
      const pid = a.patientId ? String(a.patientId) : null;
      if (!pid) continue;
      const name = a.patientName || 'Patient';
      if (!byPatient.has(pid)) byPatient.set(pid, { patientId: pid, patientName: name });
      else if (name && byPatient.get(pid).patientName === 'Patient') {
        byPatient.get(pid).patientName = name;
      }
    }

    let allVitals = await readDB(VITALS_FILE);
    if (!Array.isArray(allVitals)) allVitals = [];

    const entries = [...byPatient.values()];
    const access = await Promise.all(
      entries.map(({ patientId }) => doctorCanAccessPatient(patientId, doctor))
    );

    const allowedIds = entries.filter((_, i) => access[i]).map((e) => e.patientId);

    let dbVitals = [];
    let openCareAlerts = [];
    if (allowedIds.length > 0) {
      [dbVitals, openCareAlerts] = await Promise.all([
        prisma.vitalReading.findMany({
          where: { patientId: { in: allowedIds } },
          orderBy: { recordedAt: 'desc' },
          take: 3000,
        }),
        prisma.careAlert.findMany({
          where: { patientId: { in: allowedIds }, resolvedAt: null },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
    }

    const dbVitalsNormalized = dbVitals.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      type: r.type,
      value: r.value,
      unit: r.unit,
      date: r.recordedAt.toISOString(),
    }));

    const alertsByPatient = new Map();
    for (const a of openCareAlerts) {
      const pid = a.patientId;
      if (!alertsByPatient.has(pid)) alertsByPatient.set(pid, []);
      alertsByPatient.get(pid).push({
        id: a.id,
        type: a.type,
        vitalType: a.vitalType,
        message: a.message,
        severity: a.severity,
        createdAt: a.createdAt,
      });
    }

    const patients = [];
    entries.forEach(({ patientId, patientName }, i) => {
      if (!access[i]) return;
      const legacyRows = allVitals.filter((v) => String(v.patientId) === patientId);
      const prismaRows = dbVitalsNormalized.filter((v) => String(v.patientId) === patientId);
      const rows = [...prismaRows, ...legacyRows];
      const summary = summarizeVitalsRows(rows);
      patients.push({
        patientId,
        patientName,
        openCareAlerts: alertsByPatient.get(patientId) || [],
        ...summary,
      });
    });

    patients.sort((a, b) => {
      const ac = (a.alerts?.length || 0) + (a.openCareAlerts?.length || 0) ? 1 : 0;
      const bc = (b.alerts?.length || 0) + (b.openCareAlerts?.length || 0) ? 1 : 0;
      if (bc !== ac) return bc - ac;
      return String(a.patientName).localeCompare(String(b.patientName));
    });

    return NextResponse.json({ patients });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
