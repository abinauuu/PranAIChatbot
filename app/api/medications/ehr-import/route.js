import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { readDB, writeDB, generateId } from '@/lib/db';
import { upsertDischargeMedications } from '@/lib/medications/dischargeSync';
import { fetchMedicationStatementsForPatient } from '@/lib/ehr/fhirMedicationImport';

const DB_FILE = 'medications.json';

/**
 * Pull MedicationStatement from FHIR into local discharge list (requires prior POST /api/patients/ehr-link).
 * POST { hospitalId }
 */
export async function POST(request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const hospitalId = typeof body.hospitalId === 'string' ? body.hospitalId.trim() : '';
    if (!hospitalId) {
      return NextResponse.json({ error: 'hospitalId required' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });

    const ref =
      user?.preferences?.ehr?.patientRefsByHospital?.[hospitalId]?.reference ||
      user?.preferences?.ehr?.patientRefsByHospital?.[hospitalId]?.patientId;

    const patientRef =
      typeof ref === 'string' && ref.includes('/')
        ? ref
        : typeof ref === 'string' && ref
          ? `Patient/${ref}`
          : null;

    if (!patientRef) {
      return NextResponse.json(
        {
          error: 'No FHIR patient link for this hospital. Call POST /api/patients/ehr-link first.',
          code: 'NO_EHR_LINK',
        },
        { status: 409 }
      );
    }

    const incoming = await fetchMedicationStatementsForPatient(hospitalId, patientRef);
    if (incoming.length === 0) {
      return NextResponse.json({ ok: true, upserted: 0, message: 'No MedicationStatement resources' });
    }

    let medications = await readDB(DB_FILE);
    if (!Array.isArray(medications)) medications = [];

    const next = upsertDischargeMedications(medications, userId, incoming, { generateId });
    await writeDB(DB_FILE, next);

    return NextResponse.json({ ok: true, upserted: incoming.length });
  } catch (e) {
    if (e?.code === 'UNKNOWN_HOSPITAL') {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    if (e?.code === 'FHIR') {
      return NextResponse.json(
        { error: 'FHIR MedicationStatement request failed', status: e.status },
        { status: 502 }
      );
    }
    console.error(e);
    return NextResponse.json({ error: e?.message || 'import failed' }, { status: 500 });
  }
}
