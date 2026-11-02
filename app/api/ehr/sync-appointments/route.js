import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { getVerifiedDoctor } from '@/lib/doctorCookie';
import { syncEhrAppointments } from '@/lib/ehr/appointmentsIngest';

export async function POST(request) {
  const session = await getServerSession(authOptions);
  const doctor = await getVerifiedDoctor();
  if (!session?.user?.id && !doctor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const hospitalIds = Array.isArray(body?.hospitalIds) ? body.hospitalIds.map(String) : null;
    const res = await syncEhrAppointments({ hospitalIds, sinceIso: null });
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ ok: false, error: e?.message || 'Server error' }, { status: 500 });
  }
}

