import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { setDoctorCookie, clearDoctorCookie } from '@/lib/doctorCookie';

export async function POST(request) {
  try {
    const s = process.env.DOCTOR_COOKIE_SECRET || process.env.NEXTAUTH_SECRET;
    if (!s) {
      return NextResponse.json(
        { error: 'Server misconfigured: set DOCTOR_COOKIE_SECRET or NEXTAUTH_SECRET' },
        { status: 500 }
      );
    }
    const body = await request.json();
    const { username, password } = body || {};
    if (!username || !password) {
      return NextResponse.json({ error: 'username and password required' }, { status: 400 });
    }

    const doctor = await prisma.doctor.findUnique({
      where: { username: String(username).trim().toLowerCase() },
    });

    if (!doctor || !doctor.active) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const ok = await bcrypt.compare(password, doctor.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const setOk = await setDoctorCookie(doctor.username, doctor.name, doctor.type);
    if (!setOk) return NextResponse.json({ error: 'Could not set session' }, { status: 500 });
    return NextResponse.json({ ok: true, name: doctor.name });
  } catch (e) {
    console.error('doctor auth:', e);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE() {
  await clearDoctorCookie();
  return NextResponse.json({ ok: true });
}
