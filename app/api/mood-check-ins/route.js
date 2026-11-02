import { NextResponse } from 'next/server';
import { readDB, writeDB, generateId } from '@/lib/db';
import { guardReadPatientData, guardWritePatient } from '@/lib/patientRouteAuth';

const DB_FILE = 'mood_check_ins.json';

function parseOptionalIsoDate(param) {
  if (param == null || param === '') return null;
  const d = new Date(param);
  return Number.isNaN(d.getTime()) ? null : d;
}

function inRange(dateStr, from, to) {
  const t = new Date(dateStr).getTime();
  if (Number.isNaN(t)) return false;
  if (from && t < from.getTime()) return false;
  if (to && t > to.getTime()) return false;
  return true;
}

export async function GET(req) {
  try {
    const url = new URL(req.url);
    const patientId = url.searchParams.get('patientId');
    if (!patientId) {
      return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    }
    const g = await guardReadPatientData(patientId);
    if (g.error) return g.error;

    const from = parseOptionalIsoDate(url.searchParams.get('from'));
    const to = parseOptionalIsoDate(url.searchParams.get('to'));

    let rows = await readDB(DB_FILE);
    if (!Array.isArray(rows)) rows = [];
    rows = rows.filter((r) => r.patientId === patientId);
    if (from || to) {
      rows = rows.filter((r) => inRange(r.date, from, to));
    }
    rows.sort((a, b) => new Date(b.date) - new Date(a.date));
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error fetching mood check-ins:', error);
    return NextResponse.json({ error: 'Failed to fetch mood check-ins' }, { status: 500 });
  }
}

function clampMoodStress(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x < 1 || x > 5) return null;
  return Math.round(x);
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { patientId, mood, stress } = body;

    if (!patientId) {
      return NextResponse.json({ error: 'patientId required' }, { status: 400 });
    }
    const gw = await guardWritePatient(patientId);
    if (gw.error) return gw.error;

    const moodN = clampMoodStress(mood);
    if (moodN == null) {
      return NextResponse.json({ error: 'mood must be an integer 1–5' }, { status: 400 });
    }

    let stressN = null;
    if (stress !== undefined && stress !== null && stress !== '') {
      stressN = clampMoodStress(stress);
      if (stressN == null) {
        return NextResponse.json({ error: 'stress must be an integer 1–5 when provided' }, { status: 400 });
      }
    }

    let rows = await readDB(DB_FILE);
    if (!Array.isArray(rows)) rows = [];

    const entry = {
      id: generateId(),
      patientId,
      mood: moodN,
      ...(stressN != null ? { stress: stressN } : {}),
      date: new Date().toISOString(),
    };

    rows.push(entry);
    await writeDB(DB_FILE, rows);

    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    console.error('Error saving mood check-in:', error);
    return NextResponse.json({ error: 'Failed to save mood check-in' }, { status: 500 });
  }
}
