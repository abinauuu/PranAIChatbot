import { NextResponse } from 'next/server';

/** Legacy mock endpoint — use POST /api/payments/intent with a patient session instead. */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      reason: 'deprecated',
      message: 'Use POST /api/payments/intent (create + confirm) with NextAuth session; see booking checkout flow.',
    },
    { status: 501 }
  );
}
