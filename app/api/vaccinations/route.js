import { NextResponse } from 'next/server';
import { readDB, writeDB } from '@/lib/db';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '@/lib/prisma';
import { guardReadPatientData } from '@/lib/patientRouteAuth';
import { canAccessPatient } from '@/lib/apiAuth';
import {
  STANDARD_SCHEDULE,
  calculateVaccinationStatus,
} from '@/lib/pediatricVaccinationSchedule';
import { resolvePatientAgeContext } from '@/lib/patientAgeContext';
import {
  resolveVaccinationChildKey,
  isSingleProfileChildKey,
} from '@/lib/vaccinationChildKey';

const VACCINATIONS_FILE = 'vaccinations.json';

function rowChildKey(r) {
  return String(r.childId ?? '');
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get('patientId');
    if (!patientId) return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    const access = await canAccessPatient(patientId);
    if (!access.ok) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let prefs = {};
    try {
      const u = await prisma.user.findUnique({
        where: { id: patientId },
        select: { preferences: true },
      });
      prefs = u?.preferences && typeof u.preferences === 'object' ? u.preferences : {};
    } catch {
      prefs = {};
    }

    let records = await readDB(VACCINATIONS_FILE);
    if (!Array.isArray(records)) records = [];

    const profileChildrenWithIds = Array.isArray(prefs?.pediatric?.children)
      ? prefs.pediatric.children.filter((c) => c?.id)
      : [];
    const rawChildQ = searchParams.get('childId');
    const childQuerySet = rawChildQ != null && String(rawChildQ).trim() !== '';
    const doctorAllBuckets =
      access.asDoctor && profileChildrenWithIds.length > 1 && !childQuerySet;

    if (doctorAllBuckets) {
      const patientRecords = records.filter((r) => r.patientId === patientId);
      const enrichedRecords = await Promise.all(
        patientRecords.map(async (r) => {
          const ck = rowChildKey(r);
          const { ageMonths } = await resolvePatientAgeContext(patientId, ck || null);
          return {
            ...r,
            status: calculateVaccinationStatus(r, ageMonths),
          };
        })
      );
      return NextResponse.json(enrichedRecords);
    }

    const childKey = resolveVaccinationChildKey(prefs, rawChildQ);

    let patientRecords = records.filter(
      (r) => r.patientId === patientId && rowChildKey(r) === childKey
    );

    if (
      patientRecords.length === 0 &&
      childKey !== '' &&
      isSingleProfileChildKey(childKey, prefs)
    ) {
      const legacy = records.filter(
        (r) => r.patientId === patientId && rowChildKey(r) === ''
      );
      if (legacy.length > 0) {
        records = records.map((r) =>
          r.patientId === patientId && rowChildKey(r) === ''
            ? { ...r, childId: childKey }
            : r
        );
        await writeDB(VACCINATIONS_FILE, records);
        patientRecords = records.filter(
          (r) => r.patientId === patientId && rowChildKey(r) === childKey
        );
      }
    }

    const { ageMonths: patientAgeInMonths } = await resolvePatientAgeContext(patientId, childKey || null);

    if (patientRecords.length === 0) {
      const initialRecords = STANDARD_SCHEDULE.map((v) => ({
        id: uuidv4(),
        patientId,
        childId: childKey ? childKey : undefined,
        vaccineName: v.name,
        doseNumber: v.dose,
        scheduledAge: v.age,
        status: 'Pending',
        administeredDate: null,
      }));

      records = [...records, ...initialRecords];
      await writeDB(VACCINATIONS_FILE, records);
      patientRecords = initialRecords;
    }

    const enrichedRecords = patientRecords.map((r) => ({
      ...r,
      status: calculateVaccinationStatus(r, patientAgeInMonths),
    }));

    return NextResponse.json(enrichedRecords);
  } catch (error) {
    console.error('Error fetching vaccinations:', error);
    return NextResponse.json({ error: 'Failed to fetch vaccinations' }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const body = await req.json();
    const { id, status, administeredDate } = body;

    let records = await readDB(VACCINATIONS_FILE);
    if (!Array.isArray(records)) records = [];
    const recordIndex = records.findIndex((r) => r.id === id);

    if (recordIndex === -1) {
      return NextResponse.json({ error: 'Record not found' }, { status: 404 });
    }

    const patientId = records[recordIndex].patientId;
    const access = await canAccessPatient(patientId);
    if (!access.ok) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const merged = {
      ...records[recordIndex],
      status: status != null ? status : records[recordIndex].status,
      administeredDate:
        administeredDate != null ? administeredDate : records[recordIndex].administeredDate,
    };

    if (access.asDoctor) {
      if (merged.status !== 'Completed' || !merged.administeredDate) {
        return NextResponse.json(
          { error: 'Doctors may only mark vaccinations completed with an administered date.' },
          { status: 403 }
        );
      }
    }

    records[recordIndex] = merged;

    await writeDB(VACCINATIONS_FILE, records);

    return NextResponse.json(records[recordIndex]);
  } catch (error) {
    console.error('Error updating vaccination:', error);
    return NextResponse.json({ error: 'Failed to update vaccination' }, { status: 500 });
  }
}
