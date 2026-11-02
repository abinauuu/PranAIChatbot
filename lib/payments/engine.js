/**
 * Payment intents for UPI, cards, and wallets (PSP abstraction).
 * Live: PAYMENTS_MODE=live and PAYMENTS_PSP=razorpay | stripe (see razorpayServer.js / stripeServer.js).
 */

import {
  razorpayConfigured,
  razorpayCreateOrder,
  verifyRazorpayPaymentSignature,
} from '@/lib/payments/razorpayServer';
import {
  stripeConfigured,
  stripeCreatePaymentIntent,
  stripeRetrievePaymentIntent,
} from '@/lib/payments/stripeServer';

const RAILS = ['upi', 'card', 'wallet'];

function assertRail(rail) {
  const r = String(rail || '').toLowerCase();
  if (!RAILS.includes(r)) {
    throw new Error(`Invalid payment rail: ${rail}. Use one of: ${RAILS.join(', ')}`);
  }
  return r;
}

export async function createPaymentIntent({
  amountMinorUnits,
  currency = 'INR',
  rail,
  appointmentId,
  patientId,
  description,
} = {}) {
  if (amountMinorUnits == null || Number(amountMinorUnits) <= 0) {
    throw new Error('amountMinorUnits required (positive integer in smallest currency unit)');
  }
  const r = assertRail(rail);
  const live = process.env.PAYMENTS_MODE === 'live';

  if (live) {
    const psp = (process.env.PAYMENTS_PSP || 'razorpay').toLowerCase();
    if (psp === 'razorpay') {
      if (!razorpayConfigured()) {
        throw new Error('Live Razorpay requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET');
      }
      const order = await razorpayCreateOrder({
        amountMinorUnits: Number(amountMinorUnits),
        currency,
        receipt: appointmentId ? `appt_${appointmentId}`.slice(0, 40) : undefined,
        notes: {
          patientId: patientId || '',
          appointmentId: appointmentId || '',
          rail: r,
        },
      });
      return {
        mock: false,
        psp: 'razorpay',
        id: order.orderId,
        razorpayOrderId: order.orderId,
        razorpayKeyId: process.env.RAZORPAY_KEY_ID?.trim() || null,
        amountMinorUnits: Number(amountMinorUnits),
        currency: order.currency || currency,
        rail: r,
        appointmentId: appointmentId || null,
        patientId: patientId || null,
        description: description || 'Appointment hold',
        nextAction: {
          type: r === 'upi' ? 'upi_collect' : r === 'wallet' ? 'redirect_wallet' : 'hosted_checkout',
          url: null,
        },
      };
    }
    if (psp === 'stripe') {
      if (!stripeConfigured()) {
        throw new Error('Live Stripe requires STRIPE_SECRET_KEY');
      }
      const pi = await stripeCreatePaymentIntent({
        amountMinorUnits: Number(amountMinorUnits),
        currency,
        metadata: {
          patientId: patientId ? String(patientId) : '',
          appointmentId: appointmentId ? String(appointmentId) : '',
          rail: r,
        },
      });
      return {
        mock: false,
        psp: 'stripe',
        id: pi.id,
        stripeClientSecret: pi.clientSecret,
        stripePublishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null,
        amountMinorUnits: Number(amountMinorUnits),
        currency: pi.currency || currency.toLowerCase(),
        rail: r,
        appointmentId: appointmentId || null,
        patientId: patientId || null,
        description: description || 'Appointment hold',
        nextAction: { type: 'stripe_payment_element', url: null },
      };
    }
    throw new Error(`PAYMENTS_PSP=${psp} is not implemented; use razorpay, stripe, or omit PAYMENTS_MODE=live`);
  }

  const id = `pi_mock_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return {
    mock: true,
    id,
    clientSecret: `${id}_secret`,
    amountMinorUnits: Number(amountMinorUnits),
    currency,
    rail: r,
    appointmentId: appointmentId || null,
    patientId: patientId || null,
    description: description || 'Appointment hold',
    nextAction: {
      type: r === 'upi' ? 'upi_collect' : r === 'wallet' ? 'redirect_wallet' : 'hosted_checkout',
      url: null,
    },
  };
}

export async function confirmPaymentIntent({
  intentId,
  patientId,
  razorpayPaymentId,
  razorpaySignature,
  psp: pspOverride,
} = {}) {
  if (!intentId) throw new Error('intentId required');
  const live = process.env.PAYMENTS_MODE === 'live';

  if (live) {
    let psp = (pspOverride || process.env.PAYMENTS_PSP || 'razorpay').toLowerCase();
    if (!pspOverride && String(intentId).startsWith('pi_')) {
      psp = 'stripe';
    }
    if (psp === 'razorpay') {
      const ok = verifyRazorpayPaymentSignature(intentId, razorpayPaymentId, razorpaySignature);
      if (!ok) throw new Error('Invalid Razorpay payment signature');
      return {
        mock: false,
        status: 'succeeded',
        intentId,
        psp: 'razorpay',
        razorpayPaymentId: razorpayPaymentId || null,
        patientId: patientId || null,
        capturedAt: new Date().toISOString(),
      };
    }
    if (psp === 'stripe') {
      const pi = await stripeRetrievePaymentIntent(intentId);
      if (pi.status !== 'succeeded') {
        throw new Error(`Stripe payment not completed (status: ${pi.status})`);
      }
      const metaPid = pi.metadata?.patientId;
      if (patientId && metaPid && String(metaPid) !== String(patientId)) {
        throw new Error('Payment intent does not match this patient');
      }
      return {
        mock: false,
        status: 'succeeded',
        intentId: pi.id,
        psp: 'stripe',
        stripePaymentIntentId: pi.id,
        patientId: patientId || null,
        capturedAt: new Date().toISOString(),
      };
    }
    throw new Error(`PAYMENTS_PSP=${psp} confirm not implemented`);
  }

  return {
    mock: true,
    status: 'succeeded',
    intentId,
    patientId: patientId || null,
    capturedAt: new Date().toISOString(),
  };
}

export { RAILS as PAYMENT_RAILS };
