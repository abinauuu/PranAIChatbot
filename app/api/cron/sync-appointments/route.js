import { NextResponse } from 'next/server';
import { syncEhrAppointments } from '@/lib/ehr/appointmentsIngest';

export async function POST(request) {
  const auth = request.headers.get('authorization');
  const secret = process.env.CRON_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const since = searchParams.get('since');
    const res = await syncEhrAppointments({ sinceIso: since || null });
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ ok: false, error: e?.message || 'Server error' }, { status: 500 });
  }
}

