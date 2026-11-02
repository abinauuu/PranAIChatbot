import { getVitalStatus } from '@/lib/vitalsThresholds';

/**
 * @param {string} patientId
 * @param {string} type
 * @param {string|number} value
 * @returns {{ patientId: string, type: string, vitalType: string, message: string, severity: string } | null}
 */
export function buildCareAlertFromVital(patientId, type, value) {
  if (!patientId || !type || value === undefined || value === null) return null;
  const st = getVitalStatus(type, value);
  if (st.status === 'normal' || type === 'weight') return null;
  const severity = st.status === 'high' ? 'warn' : 'info';
  const message = `${type.replace(/_/g, ' ')} ${st.label.toLowerCase()}: ${value}`;
  return {
    patientId,
    type: 'vital_threshold',
    vitalType: type,
    message,
    severity,
  };
}
