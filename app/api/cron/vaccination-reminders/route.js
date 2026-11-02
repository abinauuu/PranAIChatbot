import { NextResponse } from 'next/server';
import { runVaccinationDueReminderPass } from '@/lib/notifications/vaccinationDueReminders';

/** POST /api/cron/vaccination-reminders — pediatric due/overdue dose digests (Bearer CRON_SECRET). */
export async function POST(request) {
  const auth = request.headers.get('authorization');
  const secret = process.env.CRON_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const out = await runVaccinationDueReminderPass();
    return NextResponse.json(out);
  } catch (e) {
    console.error('vaccination-reminders cron', e);
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
