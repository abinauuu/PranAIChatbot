import { NextResponse } from 'next/server';

/**
 * Validates Authorization: Bearer <ADMIN_API_KEY> for /api/admin/* routes.
 * Returns null if authorized, or a NextResponse to return if not.
 */
export function requireAdminBearer(request) {
  const key = process.env.ADMIN_API_KEY?.trim();
  if (!key) {
    return NextResponse.json(
      { error: 'Server misconfigured: ADMIN_API_KEY is not set' },
      { status: 503 }
    );
  }

  const auth = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  const token = match?.[1]?.trim();
  if (!token || token !== key) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return null;
}
