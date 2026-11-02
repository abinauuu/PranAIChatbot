import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData } from '@/lib/patientRouteAuth';
import { canAccessPatient } from '@/lib/apiAuth';
import { collectTestResultIdsForVisit } from '@/lib/visits/finalizeVisitTestResults';

const VISITS_FILE = 'visits.json';
const TEST_RESULTS_FILE = 'test_results.json';

async function ensureVisits() {
  let v = await readDB(VISITS_FILE);
  if (!Array.isArray(v)) {
    v = [];
    await writeDB(VISITS_FILE, v);
  }
  return v;
}

async function ensureTestResults() {
  let r = await readDB(TEST_RESULTS_FILE);
  if (!Array.isArray(r)) {
    r = [];
    await writeDB(TEST_RESULTS_FILE, r);
  }
  return r;
}

export async function POST(req) {
  try {
    const body = await req.json();
    const {
      patientId,
      doctorId,
      date,
      notes: bodyNotes,
      diagnosis: bodyDiagnosis,
      prescriptions = [],
      testResultIds = [],
      status: rawStatus,
    } = body;
    const notes = bodyNotes === undefined || bodyNotes === null ? '' : String(bodyNotes);
    const diagnosis =
      bodyDiagnosis === undefined || bodyDiagnosis === null ? '' : String(bodyDiagnosis);
    if (!patientId || !doctorId || !date) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const access = await canAccessPatient(patientId);
    if (!access.ok) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const status =
      rawStatus === 'in_progress' || rawStatus === 'completed' ? rawStatus : 'completed';

    const now = new Date().toISOString();
    const newVisit = {
      id: generateId(),
      patientId,
      doctorId,
      date,
      notes,
      diagnosis,
      prescriptions,
      testResultIds: Array.isArray(testResultIds) ? testResultIds : [],
      status,
      createdAt: now,
      updatedAt: now,
      endedAt: status === 'completed' ? now : null,
    };

    const visits = await ensureVisits();
    visits.push(newVisit);
    await writeDB(VISITS_FILE, visits);
    return NextResponse.json(newVisit, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create visit' }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const body = await req.json();
    const { id, patientId, notes, diagnosis, status: rawStatus, testResultIds: bodyTestIds } = body || {};
    if (!id || !patientId) {
      return NextResponse.json({ error: 'id and patientId required' }, { status: 400 });
    }

    const access = await canAccessPatient(patientId);
    if (!access.ok) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const visits = await ensureVisits();
    const idx = visits.findIndex((v) => String(v.id) === String(id) && String(v.patientId) === String(patientId));
    if (idx < 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const prev = visits[idx];
    const now = new Date().toISOString();
    const nextStatus =
      rawStatus === 'in_progress' || rawStatus === 'completed'
        ? rawStatus
        : prev.status || 'completed';

    let mergedTestIds = Array.isArray(prev.testResultIds) ? [...prev.testResultIds] : [];
    if (nextStatus === 'completed') {
      const testRows = await ensureTestResults();
      const patientRows = testRows.filter((r) => String(r.patientId) === String(patientId));
      mergedTestIds = collectTestResultIdsForVisit(id, patientRows, mergedTestIds, bodyTestIds);
    } else if (Array.isArray(bodyTestIds) && bodyTestIds.length) {
      mergedTestIds = [...new Set([...mergedTestIds.map(String), ...bodyTestIds.map(String)])];
    }

    const next = {
      ...prev,
      notes: notes !== undefined ? (notes === null ? '' : String(notes)) : prev.notes,
      diagnosis:
        diagnosis !== undefined
          ? diagnosis === null || diagnosis === ''
            ? String(diagnosis ?? '')
            : String(diagnosis)
          : prev.diagnosis,
      status: nextStatus,
      testResultIds: mergedTestIds,
      updatedAt: now,
      endedAt: nextStatus === 'completed' ? now : prev.endedAt || null,
    };

    visits[idx] = next;
    await writeDB(VISITS_FILE, visits);
    return NextResponse.json(next);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update visit' }, { status: 500 });
  }
}

export async function GET(req) {
  try {
    const patientId = new URL(req.url).searchParams.get('patientId');
    if (!patientId) return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    const visits = await ensureVisits();
    return NextResponse.json(visits.filter((v) => v.patientId === patientId));
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch visits' }, { status: 500 });
  }
}
