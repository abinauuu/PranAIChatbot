import { NextResponse } from 'next/server';
import { getVerifiedDoctor } from '@/lib/doctorCookie';

export async function GET() {
  const d = await getVerifiedDoctor();
  if (!d) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({
    username: d.u,
    name: d.n,
    type: d.t || 'General Physician',
  });
}
