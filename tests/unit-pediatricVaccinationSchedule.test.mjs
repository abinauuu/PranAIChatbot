import { describe, it, expect } from 'vitest';
import {
  STANDARD_SCHEDULE,
  calculateVaccinationStatus,
  getPatientAgeInMonths,
  getDueVaccinesFromDobDDMMYYYY,
  getAgeInMonthsFromDDMMYYYY,
  getChatDueVaccinesForAgeMonths,
} from '@/lib/pediatricVaccinationSchedule.js';

describe('pediatricVaccinationSchedule', () => {
  it('STANDARD_SCHEDULE matches expected CDC-style row count', () => {
    expect(STANDARD_SCHEDULE.length).toBe(22);
    expect(STANDARD_SCHEDULE[0]).toMatchObject({ name: 'HepB', dose: '1st', age: 'Birth' });
  });

  it('calculateVaccinationStatus respects Completed', () => {
    expect(
      calculateVaccinationStatus(
        { status: 'Completed', scheduledAge: '2 months' },
        0
      )
    ).toBe('Completed');
  });

  it('getPatientAgeInMonths uses pediatric.dateOfBirth when set', () => {
    const dob = '2024-06-15';
    const m = getPatientAgeInMonths({
      age: '5',
      preferences: { pediatric: { dateOfBirth: dob } },
    });
    expect(m).toBeGreaterThan(12);
    expect(m).toBeLessThan(36);
  });

  it('getAgeInMonthsFromDDMMYYYY parses valid DD-MM-YYYY', () => {
    expect(getAgeInMonthsFromDDMMYYYY('31-01-2024')).not.toBeNull();
    expect(getAgeInMonthsFromDDMMYYYY('invalid')).toBeNull();
  });

  it('getDueVaccinesFromDobDDMMYYYY returns [] for invalid dob', () => {
    expect(getDueVaccinesFromDobDDMMYYYY('99-99-2020')).toEqual([]);
  });

  it('getChatDueVaccinesForAgeMonths returns due/overdue labels for an older infant', () => {
    const rows = getChatDueVaccinesForAgeMonths(8);
    const names = rows.map((r) => r.name);
    expect(names).toContain('DTaP');
    expect(names.some((n) => n === 'MMR')).toBe(false);
  });
});
