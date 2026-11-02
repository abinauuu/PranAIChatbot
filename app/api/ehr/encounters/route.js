import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { canAccessPatient } from '@/lib/apiAuth';
import { getEhrPatientRefForHospital } from '@/lib/ehr/patientRefFromUser';
import { listEncountersForPatient } from '@/lib/ehr/encounters';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get('patientId')?.trim();
  const hospitalId = searchParams.get('hospitalId')?.trim();
  if (!patientId || !hospitalId) {
    return NextResponse.json({ error: 'patientId and hospitalId required' }, { status: 400 });
  }

  const access = await canAccessPatient(patientId);
  if (!access.ok) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const user = await prisma.user.findUnique({
    where: { id: patientId },
    select: { preferences: true },
  });
  const link = getEhrPatientRefForHospital(user?.preferences, hospitalId);
  if (!link) {
    return NextResponse.json({ linked: false, encounters: [] });
  }

  const out = await listEncountersForPatient(hospitalId, link.reference);
  return NextResponse.json({ linked: true, ...out });
}
