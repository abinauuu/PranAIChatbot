import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';

/**
 * GET — signed-in patient only; append-only consent history (no PHI in document keys).
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id != null ? String(session.user.id) : '';
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rows = await prisma.consentAudit.findMany({
    where: { userId },
    orderBy: { acceptedAt: 'desc' },
    take: 100,
    select: {
      id: true,
      documentKey: true,
      version: true,
      acceptedAt: true,
      meta: true,
    },
  });

  return NextResponse.json({ entries: rows });
}
