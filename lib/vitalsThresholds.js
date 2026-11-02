/**
 * Shared vital thresholds for patient monitor UI and doctor chronic overview alerts.
 */

export const VITAL_TARGET_RANGES = {
  glucose: { min: 70, max: 140, unit: 'mg/dL', label: 'Target: 70-140' },
  blood_pressure: { min: 90, max: 120, unit: 'mmHg', label: 'Target: <120/80' },
  heart_rate: { min: 60, max: 100, unit: 'bpm', label: 'Target: 60-100' },
  weight: { min: 0, max: 0, unit: 'kg', label: 'Track Change' },
};

/**
 * @param {string} type
 * @param {string|number} value
 * @returns {{ status: 'normal'|'low'|'high', color: string, label: string }}
 */
export function getVitalStatus(type, value) {
  if (!VITAL_TARGET_RANGES[type] || type === 'weight') {
    return { status: 'normal', color: '#10b981', label: 'Recorded' };
  }

  let val = parseFloat(value);
  if (type === 'blood_pressure') {
    val = parseFloat(String(value).split('/')[0]);
  }

  const { min, max } = VITAL_TARGET_RANGES[type];
  if (Number.isNaN(val)) return { status: 'normal', color: '#6b7280', label: 'Unknown' };
  if (val < min) return { status: 'low', color: '#f59e0b', label: 'Low' };
  if (val > max) return { status: 'high', color: '#ef4444', label: 'High' };
  return { status: 'normal', color: '#10b981', label: 'In Range' };
}
