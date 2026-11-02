/**
 * Legacy entry — delegates to {@link verifyEligibility} / {@link estimateCoverage}.
 * Prefer calling the engine or POST /api/insurance/verify from the client.
 */
import { verifyEligibilityDetailed, estimateCoverage } from '@/lib/insurance/engine';

export async function verifyInsurance({ provider, policyNumber, doctorType } = {}) {
  const payerId = provider;
  const memberId = policyNumber;
  if (!payerId || !memberId) {
    return { eligible: false, reason: 'Missing insurance details' };
  }

  const { eligibility, gatewayJson } = await verifyEligibilityDetailed({ payerId, memberId });
  const coverage = await estimateCoverage({
    memberId,
    procedureCode: doctorType || undefined,
    eligibilityGatewayJson: gatewayJson,
  });
  const eligible = eligibility.status === 'active';
  const coverageAmount = coverage.estimatedPlanPay ?? coverage.estimatedPatientPay ?? 0;
  const copay = coverage.copay ?? 0;
  return {
    eligible,
    coverageAmount,
    copay,
    ...(!eligible ? { reason: eligibility.reasonCode || 'Not eligible' } : {}),
    eligibility,
    coverage,
  };
}
