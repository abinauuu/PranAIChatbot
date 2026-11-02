import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { dispatchPatientNotification } from '@/lib/notifications/outbound';

/**
 * Authenticated patient: send a one-off notification to self (email / SMS / WhatsApp) using saved preferences.
 * POST { subject?, message, html? }
 */
export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const ip = clientKey(request);
  const limited = rateLimit(`notify-dispatch:${session.user.id}:${ip}`, { windowMs: 60_000, max: 5 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests', retryAfterSec: limited.retryAfterSec }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 4000) {
    return NextResponse.json({ error: 'message required (max 4000 chars)' }, { status: 400 });
  }

  const subject =
    typeof body.subject === 'string' && body.subject.trim()
      ? body.subject.trim().slice(0, 200)
      : 'Notification';

  const u = session.user;
  const contact = {
    email: u.email || null,
    mobile: u.mobile || null,
    preferences: u.preferences || {},
  };

  const results = await dispatchPatientNotification(contact, { subject, text: message, html: body.html || null });

  return NextResponse.json({ ok: true, results });
}
