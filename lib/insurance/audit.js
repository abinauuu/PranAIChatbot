import { prisma } from '@/lib/prisma';

/**
 * @param {string} memberId
 * @returns {string|null}
 */
export function memberIdSuffix(memberId) {
  if (memberId == null) return null;
  const s = String(memberId).replace(/\s/g, '');
  if (!s) return null;
  return s.length <= 4 ? '****' : s.slice(-4);
}

/**
 * @param {object|null|undefined} coverage
 */
function coverageSummaryForAudit(coverage) {
  if (!coverage || typeof coverage !== 'object') return null;
  const gw = coverage.gatewayCorrelationId;
  return {
    unconfigured: coverage.unconfigured === true,
    priorAuthRequired: coverage.priorAuthRequired,
    estimatedPlanPay: coverage.estimatedPlanPay,
    copay: coverage.copay,
    ...(typeof gw === 'string' && gw ? { gatewayCorrelationId: gw } : {}),
  };
}

/**
 * @param {{
 *   userId: string,
 *   payerId: string,
 *   memberId: string,
 *   dateOfService?: string|null,
 *   eligibility: { status?: string|null, gatewayCorrelationId?: string|null },
 *   coverage: object|null,
 *   mock: boolean,
 *   errorCode?: string|null,
 *   coverageErrorCode?: string|null,
 *   eligibilityLatencyMs?: number|null,
 *   coverageLatencyMs?: number|null,
 *   upstreamCorrelationId?: string|null,
 * }} row
 */
export async function logInsuranceVerification(row) {
  try {
    const eligCorr =
      typeof row.eligibility?.gatewayCorrelationId === 'string'
        ? row.eligibility.gatewayCorrelationId
        : null;
    const covCorr =
      row.coverage && typeof row.coverage === 'object' && row.coverage.gatewayCorrelationId
        ? String(row.coverage.gatewayCorrelationId)
        : null;
    const upstream =
      row.upstreamCorrelationId ??
      eligCorr ??
      (covCorr && !eligCorr ? covCorr : eligCorr || covCorr);

    await prisma.insuranceVerificationLog.create({
      data: {
        userId: row.userId,
        payerId: row.payerId,
        memberIdSuffix: memberIdSuffix(row.memberId),
        dateOfService: row.dateOfService ?? null,
        eligibilityStatus: row.eligibility?.status ?? null,
        coverageSummary: coverageSummaryForAudit(row.coverage),
        mock: row.mock,
        errorCode: row.errorCode ?? null,
        coverageErrorCode: row.coverageErrorCode ?? null,
        eligibilityLatencyMs: row.eligibilityLatencyMs ?? null,
        coverageLatencyMs: row.coverageLatencyMs ?? null,
        upstreamCorrelationId: upstream ?? null,
      },
    });
  } catch (e) {
    console.error('[insurance audit]', e?.message || e);
  }
}
