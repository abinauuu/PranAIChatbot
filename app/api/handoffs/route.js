import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData } from '@/lib/patientRouteAuth';
import { canAccessPatient } from '@/lib/apiAuth';

const FILE = 'handoffs.json';

async function ensureArray() {
  let v = await readDB(FILE);
  if (!Array.isArray(v)) {
    v = [];
    await writeDB(FILE, v);
  }
  return v;
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get('patientId');
    if (!patientId) return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    const items = await ensureArray();
    const out = items
      .filter((x) => String(x.patientId) === String(patientId))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Failed to fetch handoffs' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { patientId, type, title, notes, status, assignedTo, dueAt, visitId, testResultId, documentId } = body || {};
    if (!patientId || !title) return NextResponse.json({ error: 'patientId and title required' }, { status: 400 });

    const access = await canAccessPatient(patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const items = await ensureArray();
    const now = new Date().toISOString();
    const item = {
      id: generateId(),
      patientId: String(patientId),
      type: type || 'handoff',
      title: String(title),
      notes: notes ? String(notes) : null,
      status: status || 'pending',
      assignedTo: assignedTo ? String(assignedTo) : null,
      dueAt: dueAt || null,
      visitId: visitId || null,
      testResultId: testResultId || null,
      documentId: documentId || null,
      createdAt: now,
      updatedAt: now,
      deliveredAt: status === 'delivered' ? now : null,
      deliveredBy: access.asDoctor ? { doctor: access.doctor?.name || 'Doctor' } : null,
    };
    items.push(item);
    await writeDB(FILE, items);
    return NextResponse.json(item, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Failed to create handoff' }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const body = await req.json();
    const { id, patientId, status, notes } = body || {};
    if (!id || !patientId) return NextResponse.json({ error: 'id and patientId required' }, { status: 400 });

    const access = await canAccessPatient(patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const items = await ensureArray();
    const idx = items.findIndex((x) => String(x.id) === String(id) && String(x.patientId) === String(patientId));
    if (idx < 0) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const now = new Date().toISOString();
    const prev = items[idx];
    const next = {
      ...prev,
      status: status || prev.status,
      notes: notes !== undefined ? (notes ? String(notes) : null) : prev.notes,
      updatedAt: now,
    };
    if (status === 'delivered' && !prev.deliveredAt) {
      next.deliveredAt = now;
      next.deliveredBy = access.asDoctor ? { doctor: access.doctor?.name || 'Doctor' } : prev.deliveredBy;
    }
    items[idx] = next;
    await writeDB(FILE, items);
    return NextResponse.json(next);
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Failed to update handoff' }, { status: 500 });
  }
}

