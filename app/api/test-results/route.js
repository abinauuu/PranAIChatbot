import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';
import { canAccessPatient } from '@/lib/apiAuth';

const TEST_RESULTS_FILE = 'test_results.json';

async function ensureArray() {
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
    const { patientId, visitId, type, fileName, fileUrl, date, doctorName } = body;
    if (!patientId || !fileName || !fileUrl) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    // Backwards-compatible JSON POST (legacy). Prefer /api/test-results/upload for encrypted uploads.
    const access = await canAccessPatient(patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const newResult = {
      id: generateId(),
      patientId,
      visitId,
      type,
      fileName,
      fileUrl,
      date: date || new Date().toISOString(),
      doctorName: doctorName || (access.asDoctor ? access.doctor?.name : null),
      createdAt: new Date().toISOString(),
    };
    const results = await ensureArray();
    results.push(newResult);
    await writeDB(TEST_RESULTS_FILE, results);
    return NextResponse.json(newResult, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create test result' }, { status: 500 });
  }
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get('patientId');
    const visitId = searchParams.get('visitId');
    if (!patientId) {
      return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    }
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    let results = await ensureArray();
    results = results.filter((r) => r.patientId === patientId);
    if (visitId) results = results.filter((r) => r.visitId === visitId);
    results.sort((a, b) => new Date(b.date) - new Date(a.date));
    return NextResponse.json(results);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch test results' }, { status: 500 });
  }
}
