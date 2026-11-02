import { NextResponse } from 'next/server';
import { canAccessPatient } from '@/lib/apiAuth';
import { readPatientDocumentsMeta, writePatientDocumentsMeta } from '@/lib/patientDocumentStore';

export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const meta = readPatientDocumentsMeta();
    const idx = meta.findIndex((m) => m.id === id);
    if (idx < 0) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const row = meta[idx];
    const access = await canAccessPatient(row.patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const note = typeof body.note === 'string' ? body.note.slice(0, 2000) : null;

    meta[idx] = {
      ...row,
      acknowledgedAt: new Date().toISOString(),
      acknowledgmentNote: note,
    };
    writePatientDocumentsMeta(meta);

    return NextResponse.json({ ok: true, id, acknowledgedAt: meta[idx].acknowledgedAt });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Acknowledge failed' }, { status: 500 });
  }
}
