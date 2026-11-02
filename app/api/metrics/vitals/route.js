import { NextResponse } from 'next/server';

/**
 * Optional ingest for client web-vitals (see WebVitalsReporter). Enable server logging with WEB_VITALS_SERVER_LOG=1.
 * Not a full RUM product — avoids storing PHI; metrics only.
 */
export async function POST(request) {
  if (process.env.WEB_VITALS_SERVER_LOG !== '1') {
    return new NextResponse(null, { status: 204 });
  }
  try {
    const body = await request.json().catch(() => ({}));
    console.info('[web-vitals]', JSON.stringify(body));
  } catch {
    /* ignore */
  }
  return NextResponse.json({ ok: true });
}
