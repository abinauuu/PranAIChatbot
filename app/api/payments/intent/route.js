import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { createPaymentIntent, confirmPaymentIntent } from '@/lib/payments/engine';

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const {
      action = 'create',
      amountMinorUnits,
      currency,
      rail,
      appointmentId,
      description,
      intentId,
      razorpayPaymentId,
      razorpaySignature,
      psp,
    } = body;

    if (action === 'confirm') {
      const out = await confirmPaymentIntent({
        intentId,
        patientId: session.user.id,
        razorpayPaymentId,
        razorpaySignature,
        psp: typeof psp === 'string' ? psp : undefined,
      });
      return NextResponse.json(out);
    }

    const intent = await createPaymentIntent({
      amountMinorUnits,
      currency,
      rail,
      appointmentId,
      patientId: session.user.id,
      description,
    });
    return NextResponse.json(intent);
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Payment intent failed' }, { status: 400 });
  }
}
