import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';
import { canAccessPatient } from '@/lib/apiAuth';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { detectRecoveryComplications } from '@/lib/recovery/complicationSignals';

const DB_FILE = 'complications.json';

async function ensure() {
  let c = await readDB(DB_FILE);
  if (!Array.isArray(c)) {
    c = [];
    await writeDB(DB_FILE, c);
  }
  return c;
}

export async function GET(request) {
  const patientId = new URL(request.url).searchParams.get('patientId');
  const surgeryId = new URL(request.url).searchParams.get('surgeryId');
  if (!patientId) return NextResponse.json({ error: 'patientId required' }, { status: 400 });
  const g = await guardReadPatientData(patientId);
  if (g.error) return g.error;

  let filtered = await ensure();
  filtered = filtered.filter((c) => c.patientId === patientId);
  if (surgeryId) filtered = filtered.filter((c) => c.surgeryId === surgeryId);
  return NextResponse.json(filtered);
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { patientId, surgeryId, description, painLevel, feverC } = body;
    if (!patientId || !surgeryId || !description) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const gw = await guardWritePatient(patientId);
    if (gw.error) return gw.error;

    const signals = detectRecoveryComplications({
      painLevel,
      feverC,
      notes: String(description),
    });

    const complications = await ensure();
    const newComplication = {
      id: generateId(),
      patientId,
      surgeryId,
      description,
      painLevel: painLevel != null && painLevel !== '' ? Number(painLevel) : null,
      feverC: feverC != null && feverC !== '' ? Number(feverC) : null,
      flags: signals.flags,
      escalate: signals.escalate,
      signalSummary: signals.summary,
      status: 'pending',
      solution: null,
      reportedAt: new Date().toISOString(),
      resolvedAt: null,
    };
    complications.push(newComplication);
    await writeDB(DB_FILE, complications);
    return NextResponse.json(newComplication);
  } catch (e) {
    return NextResponse.json({ error: 'Failed to create complication' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { id, solution, status } = body;
    if (!id) return NextResponse.json({ error: 'Missing complication ID' }, { status: 400 });

    const complications = await ensure();
    const index = complications.findIndex((c) => c.id === id);
    if (index === -1) return NextResponse.json({ error: 'Complication not found' }, { status: 404 });
    const ownerId = complications[index].patientId;
    const access = await canAccessPatient(ownerId);
    if (!access.ok) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (solution !== undefined) complications[index].solution = solution;
    if (status !== undefined) {
      complications[index].status = status;
      if (status === 'resolved') complications[index].resolvedAt = new Date().toISOString();
    }
    await writeDB(DB_FILE, complications);
    return NextResponse.json(complications[index]);
  } catch (e) {
    return NextResponse.json({ error: 'Failed to update complication' }, { status: 500 });
  }
}
