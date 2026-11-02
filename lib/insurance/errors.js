/** Stable codes for API routes and audit logs. */

export const INSURANCE_ERROR_CODES = {
  VALIDATION: 'VALIDATION',
  CONFIG: 'CONFIG',
  TIMEOUT: 'TIMEOUT',
  UPSTREAM: 'UPSTREAM',
  NETWORK: 'NETWORK',
  PARSE: 'PARSE',
};

export class InsuranceError extends Error {
  /**
   * @param {string} message
   * @param {keyof typeof INSURANCE_ERROR_CODES} code
   * @param {{ cause?: unknown, upstreamStatus?: number }} [opts]
   */
  constructor(message, code, opts = {}) {
    super(message, opts.cause ? { cause: opts.cause } : undefined);
    this.name = 'InsuranceError';
    this.code = code;
    this.upstreamStatus = opts.upstreamStatus;
  }
}
