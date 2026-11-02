/**
 * Remove internal gateway fields before JSON responses.
 * @param {object|null|undefined} obj
 */
export function stripInsuranceGatewayMeta(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const { gatewayCorrelationId: _g, ...rest } = obj;
  return rest;
}

/**
 * REST-friendly bundle plus legacy fields for older UI.
 * @param {object} eligibility
 * @param {object|null} coverage
 * @param {{ coveragePartialFailure?: { code: string, clientMessage?: string } }} [opts]
 */
export function buildInsuranceVerifyPayload(eligibility, coverage, opts = {}) {
  const elig = stripInsuranceGatewayMeta(eligibility);
  const unconfigured = coverage?.unconfigured === true;
  const partial = opts.coveragePartialFailure;
  const cov =
    partial ? null : unconfigured ? null : coverage ? stripInsuranceGatewayMeta(coverage) : null;
  const eligible = elig.status === 'active';
  const coverageAmount = cov?.estimatedPlanPay ?? cov?.estimatedPatientPay ?? 0;
  const copay = cov?.copay ?? 0;
  let reason = null;
  if (!eligible) {
    reason =
      (typeof elig.reasonCode === 'string' && elig.reasonCode) ||
      (elig.status === 'inactive' ? 'Coverage is not active' : 'Unable to confirm eligibility');
  }

  let coverageCode;
  if (partial) coverageCode = 'coverage_error';
  else if (unconfigured) coverageCode = 'coverage_unconfigured';

  return {
    ok: true,
    eligibility: elig,
    coverage: cov,
    ...(coverageCode ? { coverageCode } : {}),
    ...(partial?.clientMessage ? { coverageMessage: partial.clientMessage } : {}),
    eligible,
    coverageAmount,
    copay,
    ...(reason ? { reason } : {}),
  };
}
