import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { verifyEligibilityDetailed, estimateCoverage } from '@/lib/insurance/engine';
import { InsuranceError } from '@/lib/insurance/errors';
import { logInsuranceVerification } from '@/lib/insurance/audit';
import { buildInsuranceVerifyPayload } from '@/lib/insurance/clientPayload';
import {
  insuranceErrorHttpStatus,
  clientSafeInsuranceMessage,
} from '@/lib/insurance/httpStatus';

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
    const { memberId, payerId, dateOfService, procedureCode, placeOfService, groupNumber } = body;

    const idempotencyKey =
      request.headers.get('idempotency-key')?.trim() ||
      (typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '') ||
      undefined;

    const tElig = Date.now();
    const { eligibility, gatewayJson } = await verifyEligibilityDetailed({
      patientId: userId,
      memberId,
      payerId,
      dateOfService,
      groupNumber: typeof groupNumber === 'string' ? groupNumber : undefined,
      idempotencyKey,
    });
    const eligibilityLatencyMs = Date.now() - tElig;

    let coverage = null;
    let coverageLatencyMs = null;
    const tCovStart = Date.now();
    try {
      coverage = await estimateCoverage({
        procedureCode,
        placeOfService,
        memberId: memberId || eligibility.memberId,
        idempotencyKey,
        eligibilityGatewayJson: gatewayJson,
      });
      coverageLatencyMs = Date.now() - tCovStart;
    } catch (covErr) {
      coverageLatencyMs = Date.now() - tCovStart;
      if (covErr instanceof InsuranceError) {
        const payload = buildInsuranceVerifyPayload(eligibility, null, {
          coveragePartialFailure: {
            code: covErr.code,
            clientMessage:
              clientSafeInsuranceMessage(covErr.code, isProd) || covErr.message,
          },
        });

        await logInsuranceVerification({
          userId,
          payerId: String(eligibility.payerId || payerId || ''),
          memberId: String(memberId || eligibility.memberId || ''),
          dateOfService: dateOfService ?? null,
          eligibility,
          coverage: null,
          mock: eligibility.mock === true,
          coverageErrorCode: covErr.code,
          eligibilityLatencyMs,
          coverageLatencyMs,
        });

        return NextResponse.json(payload);
      }
      throw covErr;
    }

    const payload = buildInsuranceVerifyPayload(eligibility, coverage);

    await logInsuranceVerification({
      userId,
      payerId: String(eligibility.payerId || payerId || ''),
      memberId: String(memberId || eligibility.memberId || ''),
      dateOfService: dateOfService ?? null,
      eligibility,
      coverage,
      mock: eligibility.mock === true,
      eligibilityLatencyMs,
      coverageLatencyMs,
    });

    return NextResponse.json(payload);
  } catch (e) {
    if (e instanceof InsuranceError) {
      if (isProd) {
        console.error('[insurance verify]', e.code, e.upstreamStatus ?? '');
      } else {
        console.error('[insurance verify]', e.code, e.message, e.upstreamStatus ?? '');
      }
      const status = insuranceErrorHttpStatus(e.code);
      const message = clientSafeInsuranceMessage(e.code, isProd) || e.message;

      await logInsuranceVerification({
        userId,
        payerId: typeof body.payerId === 'string' ? body.payerId : '',
        memberId: typeof body.memberId === 'string' ? body.memberId : '',
        dateOfService: body.dateOfService ?? null,
        eligibility: { status: 'error' },
        coverage: null,
        mock: process.env.INSURANCE_PROVIDER !== 'live',
        errorCode: e.code,
      });

      return NextResponse.json({ error: message, code: e.code }, { status });
    }

    console.error('[insurance verify]', e);
    return NextResponse.json({ error: 'Insurance verify failed' }, { status: 500 });
  }
}
