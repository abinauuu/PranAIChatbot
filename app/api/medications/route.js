import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

const DB_FILE = 'medications.json';

const SEED_DATA = [
  {
    id: 'med_1',
    patientId: 'mleiw7b6fiji4ywrw67',
    name: 'Lisinopril',
    dosage: '10mg',
    frequency: 'Once daily',
    status: 'active',
    source: 'home',
    startDate: '2026-01-01',
    prescribedBy: 'Dr. Smith',
  },
  {
    id: 'med_2',
    patientId: 'mleiw7b6fiji4ywrw67',
    name: 'Atorvastatin',
    dosage: '20mg',
    frequency: 'At bedtime',
    status: 'active',
    source: 'home',
    startDate: '2026-01-15',
    prescribedBy: 'Dr. Smith',
  },
  {
    id: 'med_3',
    patientId: 'mleiw7b6fiji4ywrw67',
    name: 'Oxycodone',
    dosage: '5mg',
    frequency: 'Every 4-6 hours as needed for pain',
    status: 'active',
    source: 'discharge',
    startDate: '2026-02-10',
    endDate: '2026-02-17',
    prescribedBy: 'Hospital Discharge Team',
    notes: 'Do not drive while taking.',
  },
  {
    id: 'med_4',
    patientId: 'mleiw7b6fiji4ywrw67',
    name: 'Lisinopril',
    dosage: '5mg',
    frequency: 'Once daily',
    status: 'recommended',
    source: 'discharge',
    startDate: '2026-02-10',
    prescribedBy: 'Hospital Discharge Team',
    notes: 'Reduced dosage post-op.',
  },
];

export async function GET(request) {
  try {
    const patientId = new URL(request.url).searchParams.get('patientId');
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    let medications = await readDB(DB_FILE);
    if (!Array.isArray(medications)) medications = [];
    if (medications.length === 0) {
      medications = SEED_DATA;
      await writeDB(DB_FILE, medications);
    } else if (!medications.some((m) => m.patientId === patientId) && patientId === 'mleiw7b6fiji4ywrw67') {
      medications = [...medications, ...SEED_DATA];
      await writeDB(DB_FILE, medications);
    }

    return NextResponse.json(medications.filter((m) => m.patientId === patientId));
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { patientId, name, dosage, frequency, status, source, notes, prescribedBy } = body;
    if (!patientId || !name) {
      return NextResponse.json({ error: 'PatientId and Name are required' }, { status: 400 });
    }
    const g = await guardWritePatient(patientId);
    if (g.error) return g.error;

    const medications = Array.isArray(await readDB(DB_FILE)) ? await readDB(DB_FILE) : [];
    const newMed = {
      id: generateId(),
      patientId,
      name,
      dosage,
      frequency,
      status: status || 'active',
      source: source || 'home',
      startDate: new Date().toISOString().split('T')[0],
      notes,
      prescribedBy: prescribedBy || undefined,
      createdAt: new Date().toISOString(),
    };
    medications.push(newMed);
    await writeDB(DB_FILE, medications);
    return NextResponse.json(newMed, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const body = await request.json();
    const { id, status, dosage, notes } = body;
    if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let medications = await readDB(DB_FILE);
    if (!Array.isArray(medications)) medications = [];
    const index = medications.findIndex((m) => m.id === id);
    if (index === -1) return NextResponse.json({ error: 'Medication not found' }, { status: 404 });
    if (String(medications[index].patientId) !== String(session.user.id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updatedMed = { ...medications[index] };
    if (status) updatedMed.status = status;
    if (dosage) updatedMed.dosage = dosage;
    if (notes) updatedMed.notes = notes;
    medications[index] = updatedMed;
    await writeDB(DB_FILE, medications);
    return NextResponse.json(updatedMed);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
