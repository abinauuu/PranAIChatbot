import { INSURANCE_ERROR_CODES } from '@/lib/insurance/errors';

/**
 * @param {string} code
 * @returns {number}
 */
export function insuranceErrorHttpStatus(code) {
  switch (code) {
    case INSURANCE_ERROR_CODES.VALIDATION:
      return 400;
    case INSURANCE_ERROR_CODES.CONFIG:
      return 503;
    case INSURANCE_ERROR_CODES.TIMEOUT:
      return 504;
    case INSURANCE_ERROR_CODES.UPSTREAM:
    case INSURANCE_ERROR_CODES.PARSE:
    case INSURANCE_ERROR_CODES.NETWORK:
      return 502;
    default:
      return 500;
  }
}

/**
 * @param {string} code
 * @param {boolean} isProduction
 */
export function clientSafeInsuranceMessage(code, isProduction) {
  if (!isProduction) return null;
  switch (code) {
    case INSURANCE_ERROR_CODES.VALIDATION:
      return 'Invalid insurance details.';
    case INSURANCE_ERROR_CODES.CONFIG:
      return 'Insurance verification is not configured.';
    case INSURANCE_ERROR_CODES.TIMEOUT:
      return 'Insurance verification timed out. Try again.';
    case INSURANCE_ERROR_CODES.UPSTREAM:
    case INSURANCE_ERROR_CODES.PARSE:
    case INSURANCE_ERROR_CODES.NETWORK:
      return 'Unable to reach the insurance service. Try again later.';
    default:
      return 'Insurance verification failed.';
  }
}
