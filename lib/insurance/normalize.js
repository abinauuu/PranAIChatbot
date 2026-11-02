/** @typedef {'active'|'inactive'|'unknown'|'error'} EligibilityStatus */

/**
 * @param {Record<string, unknown> | null | undefined} raw
 * @param {{ mock: boolean, patientId?: string|null, memberId?: string|null, payerId?: string|null, dateOfService?: string|null }} ctx
 */
export function normalizeEligibility(raw, ctx) {
  const asOf = new Date().toISOString();
  const base = {
    normalized: true,
    mock: ctx.mock,
    patientId: ctx.patientId ?? null,
    memberId: ctx.memberId ?? null,
    payerId: ctx.payerId ?? null,
    planName: null,
    effectiveDate: null,
    terminationDate: null,
    reasonCode: null,
    asOf,
  };

  if (!raw || typeof raw !== 'object') {
    return { ...base, status: /** @type {EligibilityStatus} */ ('unknown') };
  }

  /** @type {EligibilityStatus} */
  let status = 'unknown';
  const s = raw.status ?? raw.eligibilityStatus ?? raw.memberStatus;
  if (s === 'active' || s === 'inactive' || s === 'unknown' || s === 'error') {
    status = s;
  } else if (typeof raw.active === 'boolean') {
    status = raw.active ? 'active' : 'inactive';
  } else if (typeof s === 'string') {
    const low = s.toLowerCase();
    if (low === 'eligible' || low === '1' || low === 'true') status = 'active';
    else if (low.includes('inactive') || low.includes('terminated') || low.includes('denied'))
      status = 'inactive';
    else if (low.includes('active') || low.includes('current')) status = 'active';
  }

  return {
    ...base,
    status,
    patientId: raw.patientId ?? ctx.patientId ?? null,
    memberId: raw.memberId ?? ctx.memberId ?? null,
    payerId: raw.payerId ?? ctx.payerId ?? null,
    planName: (typeof raw.planName === 'string' && raw.planName) || (raw.plan && typeof raw.plan === 'object' && typeof raw.plan.name === 'string' ? raw.plan.name : null) || null,
    effectiveDate: raw.effectiveDate ?? raw.planEffectiveDate ?? null,
    terminationDate: raw.terminationDate ?? raw.planTerminationDate ?? null,
    reasonCode: raw.reasonCode ?? raw.reason ?? null,
    asOf: typeof raw.asOf === 'string' ? raw.asOf : asOf,
  };
}

/** @param {{ inNetwork?: unknown, estimatedPatientPay?: unknown, estimatedPlanPay?: unknown, copay?: unknown, deductibleRemaining?: unknown, priorAuthRequired?: unknown }} c */
export function coverageHasUsableFields(c) {
  if (!c || typeof c !== 'object') return false;
  return (
    c.inNetwork !== null ||
    c.estimatedPatientPay !== null ||
    c.estimatedPlanPay !== null ||
    c.copay !== null ||
    c.deductibleRemaining !== null ||
    c.priorAuthRequired !== null
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} raw
 * @param {{ mock: boolean, unconfigured?: boolean, procedureCode?: string|null, placeOfService?: string|null, memberId?: string|null, source?: string|null }} ctx
 */
export function normalizeCoverage(raw, ctx) {
  if (ctx.unconfigured) {
    return {
      normalized: true,
      mock: false,
      unconfigured: true,
      code: 'coverage_unconfigured',
      source: null,
      inNetwork: null,
      estimatedPatientPay: null,
      estimatedPlanPay: null,
      copay: null,
      deductibleRemaining: null,
      procedureCode: ctx.procedureCode ?? null,
      placeOfService: ctx.placeOfService ?? null,
      memberId: ctx.memberId ?? null,
      priorAuthRequired: null,
    };
  }

  const base = {
    normalized: true,
    mock: ctx.mock,
    unconfigured: false,
    code: null,
    source: ctx.source ?? null,
    procedureCode: ctx.procedureCode ?? null,
    placeOfService: ctx.placeOfService ?? null,
    memberId: ctx.memberId ?? null,
  };

  if (!raw || typeof raw !== 'object') {
    return {
      ...base,
      inNetwork: null,
      estimatedPatientPay: null,
      estimatedPlanPay: null,
      copay: null,
      deductibleRemaining: null,
      priorAuthRequired: null,
    };
  }

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const bool = (v) => (typeof v === 'boolean' ? v : null);

  return {
    ...base,
    inNetwork: bool(raw.inNetwork) ?? (raw.inNetwork === 'Y' ? true : raw.inNetwork === 'N' ? false : null),
    estimatedPatientPay: num(raw.estimatedPatientPay) ?? num(raw.patientPay),
    estimatedPlanPay: num(raw.estimatedPlanPay) ?? num(raw.planPay),
    copay: num(raw.copay),
    deductibleRemaining: num(raw.deductibleRemaining),
    priorAuthRequired: bool(raw.priorAuthRequired) ?? null,
  };
}
