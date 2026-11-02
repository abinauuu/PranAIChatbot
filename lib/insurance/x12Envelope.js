/**
 * ASC X12 270/271 semantics as JSON (not raw EDI). Middleware can map to true EDI or REST.
 * When INSURANCE_X12_ENVELOPE=1, outbound eligibility/coverage POST bodies include `x12`.
 */

/**
 * @param {{ memberId: string, payerId: string, patientId?: string|null, dateOfService?: string|null, groupNumber?: string|null }} ctx
 */
export function buildEligibility270Envelope(ctx) {
  const dos = ctx.dateOfService || new Date().toISOString().slice(0, 10);
  return {
    transactionSetId: '270',
    transactionPurpose: 'ELIGIBILITY_INQUIRY',
    control: {
      generatedAt: new Date().toISOString(),
    },
    informationSource: {
      payerId: String(ctx.payerId || '').trim(),
    },
    subscriber: {
      memberId: String(ctx.memberId || '').trim(),
      groupNumber: ctx.groupNumber ? String(ctx.groupNumber).trim() : null,
    },
    patient: ctx.patientId ? { internalPatientId: String(ctx.patientId) } : null,
    eligibility: {
      dateOfService: dos,
      serviceType: '30', // health benefit plan coverage (common 270 default)
    },
  };
}

/**
 * If a gateway returns 271-shaped JSON, lift fields for {@link normalizeEligibility}.
 * @param {Record<string, unknown>} raw
 */
export function lift271ToEligibilityRaw(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inner = raw.eligibility271 || raw.x12_271 || raw.transaction271;
  const src = inner && typeof inner === 'object' ? inner : raw;
  const status =
    src.eligibilityStatus ||
    src.status ||
    src.memberStatus ||
    (src.active === true ? 'active' : src.active === false ? 'inactive' : undefined);
  const planName = src.planName || src.plan?.name;
  return {
    status,
    planName,
    effectiveDate: src.effectiveDate || src.planEffectiveDate,
    terminationDate: src.terminationDate || src.planTerminationDate,
    reasonCode: src.reasonCode || src.reason,
    memberId: src.memberId,
    payerId: src.payerId,
    patientId: src.patientId,
  };
}

/**
 * @param {Record<string, unknown>} raw
 */
export function lift271ToCoverageRaw(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inner = raw.coverage271 || raw.x12_271_coverage || raw.benefits;
  const src = inner && typeof inner === 'object' ? inner : raw;
  return {
    inNetwork: src.inNetwork,
    estimatedPatientPay: src.estimatedPatientPay ?? src.patientResponsibility,
    estimatedPlanPay: src.estimatedPlanPay ?? src.planPay,
    copay: src.copay,
    deductibleRemaining: src.deductibleRemaining,
    priorAuthRequired: src.priorAuthRequired,
  };
}
