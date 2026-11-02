import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { listSlots } from '@/lib/ehr/availability';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const hospitalId = searchParams.get('hospitalId');
    const providerId = searchParams.get('providerId');
    const date = searchParams.get('date');
    const endDate = searchParams.get('endDate');
    const refresh = searchParams.get('refresh') === '1' || searchParams.get('refresh') === 'true';
    if (refresh) {
      const session = await getServerSession(authOptions);
      const uid = session?.user?.id ? String(session.user.id) : null;
      const ip = clientKey(req);
      const lim = uid
        ? rateLimit(`ehr_slots_refresh:user:${uid}`, { windowMs: 60_000, max: 40 })
        : rateLimit(`ehr_slots_refresh:ip:${ip}`, { windowMs: 60_000, max: 12 });
      if (!lim.ok) {
        return NextResponse.json(
          { error: 'Too many refresh requests', retryAfterSec: lim.retryAfterSec },
          { status: 429, headers: { 'Retry-After': String(lim.retryAfterSec) } }
        );
      }
    }
    const data = await listSlots({ hospitalId, providerId, date, endDate, bypassCache: refresh });
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      { hospital: null, slots: [], cache: { hit: false }, error: e?.message || 'Server error' },
      { status: 500 }
    );
  }
}

