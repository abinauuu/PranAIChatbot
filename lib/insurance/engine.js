/**
 * Insurance verification & coverage (adapter + normalization).
 * Live: INSURANCE_PROVIDER=live, INSURANCE_ELIGIBILITY_URL; optional INSURANCE_COVERAGE_URL.
 * When INSURANCE_COVERAGE_URL is unset, coverage may still be derived from the eligibility
 * gateway JSON if it includes 271/benefits shapes (lift271ToCoverageRaw).
 */

import {
  verifyEligibilityHttp,
  estimateCoverageHttp,
} from '@/lib/insurance/httpAdapter';
import { InsuranceError, INSURANCE_ERROR_CODES } from '@/lib/insurance/errors';
import {
  normalizeEligibility,
  normalizeCoverage,
  coverageHasUsableFields,
} from '@/lib/insurance/normalize';
import { validateEligibilityInput } from '@/lib/insurance/validate';
import { lift271ToCoverageRaw, lift271ToEligibilityRaw } from '@/lib/insurance/x12Envelope';

/**
 * @param {Record<string, unknown>} gatewayJson
 * @param {{ procedureCode?: string|null, placeOfService?: string|null, memberId?: string|null }} ctx
 */
function coverageFromEligibilityGatewayJson(gatewayJson, ctx) {
  if (!gatewayJson || typeof gatewayJson !== 'object') return null;
  const lifted = lift271ToCoverageRaw(gatewayJson);
  const merged = lifted ? { ...gatewayJson, ...lifted } : gatewayJson;
  const normalized = normalizeCoverage(merged, {
    mock: false,
    procedureCode: ctx.procedureCode ?? null,
    placeOfService: ctx.placeOfService ?? null,
    memberId: ctx.memberId ?? null,
    source: 'eligibility_response',
  });
  return coverageHasUsableFields(normalized) ? normalized : null;
}

/**
 * Same as {@link verifyEligibility} but also returns raw merged gateway JSON (live only)
 * for deriving embedded coverage when INSURANCE_COVERAGE_URL is unset.
 */
export async function verifyEligibilityDetailed({
  patientId,
  memberId,
  payerId,
  dateOfService,
  groupNumber,
  idempotencyKey,
} = {}) {
  const { memberId: mId, payerId: pId } = validateEligibilityInput({ memberId, payerId });
  const useMock = process.env.INSURANCE_PROVIDER !== 'live';

  if (useMock) {
    const raw = {
      status: 'active',
      patientId: patientId || null,
      memberId: mId,
      payerId: pId,
      planName: 'Demo PPO',
      effectiveDate: dateOfService || new Date().toISOString().slice(0, 10),
    };
    const eligibility = normalizeEligibility(raw, {
      mock: true,
      patientId: patientId || null,
      memberId: mId,
      payerId: pId,
      dateOfService: dateOfService || null,
    });
    return { eligibility, gatewayJson: null };
  }

  if (!process.env.INSURANCE_ELIGIBILITY_URL?.trim()) {
    throw new InsuranceError(
      'INSURANCE_PROVIDER=live requires INSURANCE_ELIGIBILITY_URL',
      INSURANCE_ERROR_CODES.CONFIG
    );
  }

  const { json, correlationId } = await verifyEligibilityHttp({
    patientId,
    memberId: mId,
    payerId: pId,
    dateOfService,
    groupNumber,
    idempotencyKey,
  });
  const lifted = lift271ToEligibilityRaw(json);
  const merged = lifted ? { ...json, ...lifted } : json;
  const normalized = normalizeEligibility(
    {
      ...merged,
      patientId: merged.patientId ?? patientId,
      memberId: merged.memberId ?? mId,
      payerId: merged.payerId ?? pId,
    },
    {
      mock: false,
      patientId: patientId || null,
      memberId: mId,
      payerId: pId,
      dateOfService: dateOfService || null,
    }
  );
  if (correlationId) normalized.gatewayCorrelationId = correlationId;
  const gatewayJson = merged && typeof merged === 'object' ? merged : null;
  return { eligibility: normalized, gatewayJson };
}

export async function verifyEligibility(args) {
  const { eligibility } = await verifyEligibilityDetailed(args);
  return eligibility;
}

export async function estimateCoverage({
  procedureCode,
  placeOfService,
  memberId,
  idempotencyKey,
  eligibilityGatewayJson = null,
} = {}) {
  const useMock = process.env.INSURANCE_PROVIDER !== 'live';

  if (useMock) {
    const code = procedureCode ? String(procedureCode) : '';
    const forcePrior =
      process.env.INSURANCE_MOCK_PRIOR_AUTH === '1' || /^99\d{3}$/.test(code);
    const raw = {
      inNetwork: true,
      estimatedPatientPay: 40,
      estimatedPlanPay: 160,
      copay: 25,
      deductibleRemaining: 200,
      priorAuthRequired: forcePrior,
    };
    return normalizeCoverage(raw, {
      mock: true,
      procedureCode: procedureCode || null,
      placeOfService: placeOfService || null,
      memberId: memberId || null,
      source: 'mock',
    });
  }

  const coverageUrl = process.env.INSURANCE_COVERAGE_URL?.trim();
  if (!coverageUrl) {
    const embedded = eligibilityGatewayJson
      ? coverageFromEligibilityGatewayJson(eligibilityGatewayJson, {
          procedureCode,
          placeOfService,
          memberId,
        })
      : null;
    if (embedded) {
      embedded.source = 'eligibility_response';
      return embedded;
    }
    return normalizeCoverage(null, {
      mock: false,
      unconfigured: true,
      procedureCode: procedureCode || null,
      placeOfService: placeOfService || null,
      memberId: memberId || null,
    });
  }

  const { json, correlationId } = await estimateCoverageHttp({
    procedureCode,
    placeOfService,
    memberId,
    idempotencyKey,
  });
  const lifted = lift271ToCoverageRaw(json);
  const merged = lifted ? { ...json, ...lifted } : json;
  const normalized = normalizeCoverage(merged, {
    mock: false,
    procedureCode: procedureCode || null,
    placeOfService: placeOfService || null,
    memberId: memberId || null,
    source: 'coverage_endpoint',
  });
  if (correlationId) normalized.gatewayCorrelationId = correlationId;
  return normalized;
}
