import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { detectRecoveryComplications } from '@/lib/recovery/complicationSignals';

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json().catch(() => ({}));
    const out = detectRecoveryComplications(body);
    return NextResponse.json({ patientId: session.user.id, ...out });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Failed' }, { status: 400 });
  }
}
