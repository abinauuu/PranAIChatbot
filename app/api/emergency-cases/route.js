import { NextResponse } from 'next/server';
import { canAccessPatient } from '@/lib/apiAuth';
import { createEmergencyCase, listEmergencyCases } from '@/lib/escalation/emergencyCases';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get('patientId');
    if (!patientId) return NextResponse.json({ error: 'patientId required' }, { status: 400 });

    const access = await canAccessPatient(patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const cases = await listEmergencyCases({ patientId });
    return NextResponse.json(cases);
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Failed to fetch emergency cases' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { patientId, symptoms, summary, language, contact } = body || {};
    if (!symptoms) return NextResponse.json({ error: 'symptoms required' }, { status: 400 });

    // PatientId is optional for public triage flows; if provided, enforce access.
    if (patientId) {
      const access = await canAccessPatient(patientId);
      if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const item = await createEmergencyCase({ patientId, symptoms, summary, language, contact });
    return NextResponse.json(item, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Failed to create emergency case' }, { status: 500 });
  }
}

