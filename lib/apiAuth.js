import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { getVerifiedDoctor } from '@/lib/doctorCookie';
import { doctorCanAccessPatient } from '@/lib/doctorPatientAccess';

export async function getPatientSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return session;
}

/** Patient owns resource OR verified doctor (read-any-patient for staff UI). */
export async function canAccessPatient(patientId) {
  if (!patientId) return { ok: false, reason: 'no_patient' };
  const session = await getPatientSession();
  const uid = session ? String(session.user.id) : null;
  if (uid && uid === String(patientId)) return { ok: true, session, doctor: null, asDoctor: false };
  const doctor = await getVerifiedDoctor();
  if (doctor) {
    const ok = await doctorCanAccessPatient(patientId, doctor);
    if (!ok) return { ok: false, reason: 'doctor_not_assigned' };
    return { ok: true, session: null, doctor, asDoctor: true };
  }
  return { ok: false, reason: 'forbidden' };
}

/** Mutations: only the patient (no doctor write-as-patient for JSON APIs). */
export async function requirePatientOwner(patientId) {
  const session = await getPatientSession();
  if (!session?.user?.id) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  if (String(session.user.id) !== String(patientId)) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  return { session };
}

export function jsonUnauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export function jsonForbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}
