import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { canAccessPatient } from '@/lib/apiAuth';

export async function guardReadPatientData(patientId) {
  if (!patientId) return { error: NextResponse.json({ error: 'patientId required' }, { status: 400 }) };
  const access = await canAccessPatient(patientId);
  if (!access.ok) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  return {};
}

export async function guardWritePatient(patientId) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  if (String(session.user.id) !== String(patientId))
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  return { session };
}

/** Patient owner or verified doctor assigned to this patient (appointments/handoffs). */
export async function guardWritePatientOrAssignedDoctor(patientId) {
  if (!patientId) return { error: NextResponse.json({ error: 'patientId required' }, { status: 400 }) };
  const access = await canAccessPatient(patientId);
  if (!access.ok) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  return { session: access.session, doctor: access.doctor, asDoctor: access.asDoctor };
}
