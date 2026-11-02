import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { createPatientBooking } from '@/lib/appointments/createPatientBooking';
import { confirmPaymentIntent } from '@/lib/payments/engine';
import { logComplianceEvent } from '@/lib/auditLog';

/**
 * Atomic-ish booking after payment: confirm intent (live/mock) then persist appointment.
 * Client should only call after Razorpay checkout success (or mock skip).
 */
export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const {
      skipPayment,
      payment,
      appointment,
    } = body;

    if (!appointment || typeof appointment !== 'object') {
      return NextResponse.json({ error: 'appointment payload required' }, { status: 400 });
    }

    if (!skipPayment && payment && typeof payment === 'object') {
      try {
        await confirmPaymentIntent({
          intentId: payment.intentId || payment.razorpayOrderId || payment.stripePaymentIntentId,
          patientId: session.user.id,
          razorpayPaymentId: payment.razorpayPaymentId,
          razorpaySignature: payment.razorpaySignature,
          psp: typeof payment.psp === 'string' ? payment.psp : undefined,
        });
      } catch (e) {
        logComplianceEvent({
          category: 'api',
          action: 'booking_payment_confirm_failed',
          subjectType: 'user',
          subjectId: session.user.id,
        });
        return NextResponse.json(
          { error: e?.message || 'Payment confirmation failed' },
          { status: 402 }
        );
      }
    }

    const result = await createPatientBooking({
      sessionUserId: session.user.id,
      body: {
        ...appointment,
        patientId: session.user.id,
      },
    });

    if (!result.ok) {
      logComplianceEvent({
        category: 'api',
        action: 'booking_after_payment_failed',
        subjectType: 'user',
        subjectId: session.user.id,
        meta: { httpStatus: result.status, code: result.code || null },
      });
      const payload = { error: result.error };
      if (result.code) payload.code = result.code;
      return NextResponse.json(payload, { status: result.status });
    }

    return NextResponse.json({ ok: true, appointment: result.appointment }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'complete failed' }, { status: 500 });
  }
}
