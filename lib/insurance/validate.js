import { InsuranceError, INSURANCE_ERROR_CODES } from '@/lib/insurance/errors';

function trimStr(v) {
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * @param {{ memberId?: string, payerId?: string }} input
 * @returns {{ memberId: string, payerId: string }}
 */
export function validateEligibilityInput(input = {}) {
  const memberId = trimStr(input.memberId);
  const payerId = trimStr(input.payerId);
  if (!memberId) {
    throw new InsuranceError('memberId is required', INSURANCE_ERROR_CODES.VALIDATION);
  }
  if (!payerId) {
    throw new InsuranceError('payerId is required', INSURANCE_ERROR_CODES.VALIDATION);
  }
  return { memberId, payerId };
}
