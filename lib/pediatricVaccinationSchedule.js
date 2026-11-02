/**
 * Simplified CDC childhood schedule (demo / education). Not a substitute for clinical guidance.
 */

export const STANDARD_SCHEDULE = [
  { name: 'HepB', dose: '1st', age: 'Birth' },
  { name: 'HepB', dose: '2nd', age: '1-2 months' },
  { name: 'Rotavirus', dose: '1st', age: '2 months' },
  { name: 'DTaP', dose: '1st', age: '2 months' },
  { name: 'Hib', dose: '1st', age: '2 months' },
  { name: 'PCV13', dose: '1st', age: '2 months' },
  { name: 'IPV', dose: '1st', age: '2 months' },
  { name: 'Rotavirus', dose: '2nd', age: '4 months' },
  { name: 'DTaP', dose: '2nd', age: '4 months' },
  { name: 'Hib', dose: '2nd', age: '4 months' },
  { name: 'PCV13', dose: '2nd', age: '4 months' },
  { name: 'IPV', dose: '2nd', age: '4 months' },
  { name: 'HepB', dose: '3rd', age: '6-18 months' },
  { name: 'Rotavirus', dose: '3rd', age: '6 months' },
  { name: 'DTaP', dose: '3rd', age: '6 months' },
  { name: 'Hib', dose: '3rd', age: '6 months' },
  { name: 'PCV13', dose: '3rd', age: '6 months' },
  { name: 'IPV', dose: '3rd', age: '6-18 months' },
  { name: 'Influenza', dose: 'Annual', age: '6 months+' },
  { name: 'MMR', dose: '1st', age: '12-15 months' },
  { name: 'Varicella', dose: '1st', age: '12-15 months' },
  { name: 'HepA', dose: '1st', age: '12-23 months' },
];

export function parseScheduledAge(ageString) {
  if (ageString === 'Birth') return { minMonths: 0, maxMonths: 0 };
  if (ageString === 'Annual') return { minMonths: 6, maxMonths: Infinity };

  const plusMatch = String(ageString).match(/^(\d+)\s*months?\+$/i);
  if (plusMatch) {
    return { minMonths: parseInt(plusMatch[1], 10), maxMonths: Infinity };
  }

  const rangeMatch = String(ageString).match(/^(\d+)-(\d+)\s*months?$/i);
  if (rangeMatch) {
    return { minMonths: parseInt(rangeMatch[1], 10), maxMonths: parseInt(rangeMatch[2], 10) };
  }

  const singleMatch = String(ageString).match(/^(\d+)\s*months?$/i);
  if (singleMatch) {
    const val = parseInt(singleMatch[1], 10);
    return { minMonths: val, maxMonths: val + 1 };
  }

  return { minMonths: 0, maxMonths: Infinity };
}

export function calculateVaccinationStatus(record, patientAgeInMonths) {
  if (record.status === 'Completed') return 'Completed';

  const { minMonths, maxMonths } = parseScheduledAge(record.scheduledAge);

  if (patientAgeInMonths < minMonths) {
    return 'Pending';
  }
  if (patientAgeInMonths >= minMonths && patientAgeInMonths <= maxMonths + 1) {
    return 'Due';
  }
  return 'Overdue';
}

const MS_PER_MONTH = 1000 * 60 * 60 * 24 * 30.44;

function monthsBetween(start, end) {
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return 0;
  return Math.floor(diffMs / MS_PER_MONTH);
}

/**
 * @param {string|null|undefined} dobIso
 * @returns {number|null}
 */
export function getAgeInMonthsFromIsoDob(dobIso) {
  const raw = dobIso != null && String(dobIso).trim() !== '' ? String(dobIso).trim() : '';
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return monthsBetween(d, new Date());
}

/**
 * @param {{ age?: string|null, createdAt?: string|Date|null, preferences?: Record<string, unknown>|null }} patient
 */
export function getPatientAgeInMonths(patient) {
  if (!patient) return 0;

  const raw = patient.preferences?.pediatric?.dateOfBirth;
  const dobIso =
    raw != null && String(raw).trim() !== '' ? String(raw).trim() : '';

  if (dobIso) {
    const d = new Date(dobIso);
    if (!Number.isNaN(d.getTime())) {
      return monthsBetween(d, new Date());
    }
  }

  const ageYears = parseInt(String(patient.age || ''), 10) || 0;

  if (ageYears <= 1 && patient.createdAt) {
    const createdAt = new Date(patient.createdAt);
    if (!Number.isNaN(createdAt.getTime())) {
      return monthsBetween(createdAt, new Date());
    }
  }

  return ageYears * 12;
}

/**
 * Chat DOB format DD-MM-YYYY → age in months (client-safe).
 */
export function getAgeInMonthsFromDDMMYYYY(dobStr) {
  const m = String(dobStr || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return null;
  const dd = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const yyyy = parseInt(m[3], 10);
  const birth = new Date(yyyy, mm - 1, dd);
  if (birth.getFullYear() !== yyyy || birth.getMonth() !== mm - 1 || birth.getDate() !== dd) {
    return null;
  }
  return monthsBetween(birth, new Date());
}

/**
 * Vaccines that are Due or Overdue at this age (aligned with STANDARD_SCHEDULE / API logic).
 * @returns {{ name: string, dose: string, scheduledAge: string }[]}
 */
export function getChatDueVaccinesForAgeMonths(ageMonths) {
  const n = Number(ageMonths);
  if (!Number.isFinite(n) || n < 0) return [];

  return STANDARD_SCHEDULE.filter((row) => {
    const synthetic = { status: 'Pending', scheduledAge: row.age };
    const st = calculateVaccinationStatus(synthetic, n);
    return st === 'Due' || st === 'Overdue';
  }).map((row) => ({
    name: row.name,
    dose: row.dose,
    scheduledAge: row.age,
  }));
}

/**
 * @param {string} dobDDMMYYYY
 * @returns {{ name: string, dose: string, scheduledAge: string }[]}
 */
export function getDueVaccinesFromDobDDMMYYYY(dobDDMMYYYY) {
  const months = getAgeInMonthsFromDDMMYYYY(dobDDMMYYYY);
  if (months === null) return [];
  return getChatDueVaccinesForAgeMonths(months);
}
