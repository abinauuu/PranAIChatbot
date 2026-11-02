import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rateLimit';

function stripSensitive(user) {
  if (!user) return null;
  const { password: _p, ...rest } = user;
  return rest;
}

/**
 * GET — JSON export of the signed-in patient (no password hash).
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id != null ? String(session.user.id) : '';
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const limited = rateLimit(`profile-export:${userId}`, { windowMs: 60 * 60 * 1000, max: 10 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many export requests. Try again later.', retryAfter: limited.retryAfterSec },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { medicalHistory: true },
  });

  if (!user) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const body = stripSensitive(user);
  return NextResponse.json(
    {
      exportedAt: new Date().toISOString(),
      patient: body,
    },
    {
      headers: {
        'Content-Disposition': `attachment; filename="medbot-profile-${userId.slice(0, 8)}.json"`,
      },
    }
  );
}
