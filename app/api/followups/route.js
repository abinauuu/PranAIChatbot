import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData, guardWritePatientOrAssignedDoctor } from '@/lib/patientRouteAuth';

const DB_FILE = 'followups.json';

async function ensureArr() {
  let f = await readDB(DB_FILE);
  if (!Array.isArray(f)) {
    f = [];
    await writeDB(DB_FILE, f);
  }
  return f;
}

export async function GET(request) {
  try {
    const patientId = new URL(request.url).searchParams.get('patientId');
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    const followups = await ensureArr();
    const list = followups
      .filter((f) => f.patientId === patientId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return NextResponse.json(list);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { patientId, task, doctorId, doctorName, surgeryId } = body;
    if (!patientId || !task) return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
    const g = await guardWritePatientOrAssignedDoctor(patientId);
    if (g.error) return g.error;

    const followups = await ensureArr();
    const newFollowup = {
      id: generateId(),
      patientId,
      doctorId,
      doctorName: doctorName || 'Doctor',
      task,
      status: 'pending',
      surgeryId,
      createdAt: new Date().toISOString(),
    };
    followups.push(newFollowup);
    await writeDB(DB_FILE, followups);
    return NextResponse.json(newFollowup, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const body = await request.json();
    const { id, status } = body;
    if (!id || !status) return NextResponse.json({ error: 'Missing fields' }, { status: 400 });

    const followups = await ensureArr();
    const index = followups.findIndex((f) => f.id === id);
    if (index === -1) return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    const ownerId = followups[index].patientId;
    const g = await guardReadPatientData(ownerId);
    if (g.error) return g.error;
    followups[index].status = status;
    followups[index].completedAt = status === 'completed' ? new Date().toISOString() : null;
    await writeDB(DB_FILE, followups);
    return NextResponse.json(followups[index]);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Task ID required' }, { status: 400 });

    const followups = await ensureArr();
    const index = followups.findIndex((f) => f.id === id);
    if (index === -1) return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    const ownerId = followups[index].patientId;
    const g = await guardReadPatientData(ownerId);
    if (g.error) return g.error;
    followups.splice(index, 1);
    await writeDB(DB_FILE, followups);
    return NextResponse.json({ message: 'Task deleted successfully' });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
