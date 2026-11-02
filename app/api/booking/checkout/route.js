import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { verifyEligibilityDetailed, estimateCoverage } from '@/lib/insurance/engine';
import { InsuranceError } from '@/lib/insurance/errors';
import { logInsuranceVerification } from '@/lib/insurance/audit';
import {
  insuranceErrorHttpStatus,
  clientSafeInsuranceMessage,
} from '@/lib/insurance/httpStatus';
import { createPaymentIntent } from '@/lib/payments/engine';
import { stripInsuranceGatewayMeta } from '@/lib/insurance/clientPayload';

/**
 * Orchestrates optional insurance check + payment hold for a booking step.
 * Does not replace POST /api/appointments — call this before or after slot selection per product flow.
 */
export async function POST(request) {
  const isProd = process.env.NODE_ENV === 'production';
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = session.user.id;
  let body = {};
  try {
    body = await request.json().catch(() => ({}));
    const {
      appointmentDraftId,
      slot,
      hospitalId,
      skipInsurance,
      skipPayment,
      memberId,
      payerId,
      amountMinorUnits,
      currency,
      rail,
      procedureCode,
      placeOfService,
      priorAuthAcknowledged,
    } = body;

    const patientId = userId;
    let eligibility = null;
    let coverage = null;
    let paymentIntent = null;
    let coverageErrorCode = null;
    let eligibilityLatencyMs = null;
    let coverageLatencyMs = null;

    if (!skipInsurance) {
      const idempotencyKey =
        typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : undefined;
      const tElig = Date.now();
      const eligDetail = await verifyEligibilityDetailed({
        patientId,
        memberId,
        payerId,
        idempotencyKey,
      });
      eligibility = eligDetail.eligibility;
      eligibilityLatencyMs = Date.now() - tElig;

      const tCov = Date.now();
      try {
        coverage = await estimateCoverage({
          memberId: memberId || eligibility?.memberId,
          procedureCode,
          placeOfService,
          idempotencyKey,
          eligibilityGatewayJson: eligDetail.gatewayJson,
        });
        coverageLatencyMs = Date.now() - tCov;
      } catch (covErr) {
        coverageLatencyMs = Date.now() - tCov;
        if (covErr instanceof InsuranceError) {
          coverage = null;
          coverageErrorCode = covErr.code;
        } else {
          throw covErr;
        }
      }
      if (coverage?.priorAuthRequired === true && !priorAuthAcknowledged) {
        return NextResponse.json(
          {
            ok: false,
            code: 'prior_auth_required',
            message:
              'This service may require prior authorization from your payer. Confirm with your insurer or acknowledge to proceed at your own risk.',
            eligibility: stripInsuranceGatewayMeta(eligibility),
            coverage: stripInsuranceGatewayMeta(coverage),
          },
          { status: 428 }
        );
      }
    }

    if (!skipPayment && amountMinorUnits) {
      paymentIntent = await createPaymentIntent({
        amountMinorUnits,
        currency,
        rail: rail || 'upi',
        appointmentId: appointmentDraftId || null,
        patientId,
        description: slot ? `Hold for ${slot}` : 'Appointment hold',
      });
    }

    if (!skipInsurance && eligibility) {
      await logInsuranceVerification({
        userId,
        payerId: String(eligibility.payerId || payerId || ''),
        memberId: String(memberId || eligibility.memberId || ''),
        dateOfService: null,
        eligibility,
        coverage,
        mock: eligibility.mock === true,
        coverageErrorCode: coverageErrorCode || null,
        eligibilityLatencyMs,
        coverageLatencyMs,
      });
    }

    let coverageCode;
    if (coverageErrorCode) coverageCode = 'coverage_error';
    else if (coverage?.unconfigured) coverageCode = 'coverage_unconfigured';

    return NextResponse.json({
      ok: true,
      patientId,
      appointmentDraftId: appointmentDraftId || null,
      slot: slot || null,
      hospitalId: hospitalId || null,
      eligibility: stripInsuranceGatewayMeta(eligibility),
      coverage: coverage ? stripInsuranceGatewayMeta(coverage) : null,
      ...(coverageCode ? { coverageCode } : {}),
      paymentIntent,
    });
  } catch (e) {
    if (e instanceof InsuranceError) {
      if (isProd) {
        console.error('[booking checkout insurance]', e.code, e.upstreamStatus ?? '');
      } else {
        console.error('[booking checkout insurance]', e.code, e.message);
      }
      const status = insuranceErrorHttpStatus(e.code);
      const message = clientSafeInsuranceMessage(e.code, isProd) || e.message;

      await logInsuranceVerification({
        userId,
        payerId: typeof body.payerId === 'string' ? body.payerId : '',
        memberId: typeof body.memberId === 'string' ? body.memberId : '',
        dateOfService: null,
        eligibility: { status: 'error' },
        coverage: null,
        mock: process.env.INSURANCE_PROVIDER !== 'live',
        errorCode: e.code,
      });

      return NextResponse.json({ error: message, code: e.code }, { status });
    }

    return NextResponse.json({ error: e?.message || 'Checkout prepare failed' }, { status: 400 });
  }
}
