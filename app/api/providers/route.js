import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { listProviders } from '@/lib/ehr/availability';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const hospitalId = searchParams.get('hospitalId');
    const specialty = searchParams.get('specialty');
    const refresh = searchParams.get('refresh') === '1' || searchParams.get('refresh') === 'true';
    if (refresh) {
      const session = await getServerSession(authOptions);
      const uid = session?.user?.id ? String(session.user.id) : null;
      const ip = clientKey(req);
      const lim = uid
        ? rateLimit(`ehr_providers_refresh:user:${uid}`, { windowMs: 60_000, max: 25 })
        : rateLimit(`ehr_providers_refresh:ip:${ip}`, { windowMs: 60_000, max: 8 });
      if (!lim.ok) {
        return NextResponse.json(
          { error: 'Too many refresh requests', retryAfterSec: lim.retryAfterSec },
          { status: 429, headers: { 'Retry-After': String(lim.retryAfterSec) } }
        );
      }
    }
    const data = await listProviders({ hospitalId, specialty, bypassCache: refresh });
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ providers: [], error: e?.message || 'Server error' }, { status: 500 });
  }
}

