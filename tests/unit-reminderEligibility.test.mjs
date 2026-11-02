import { describe, it, expect } from 'vitest';
import { isAppointmentReminderEligible } from '@/lib/reminderEligibility';

describe('isAppointmentReminderEligible', () => {
  const slot = '2026-06-15T14:00:00.000Z|Dr A';

  it('uses reminderAt window when set', () => {
    const appt = new Date('2026-06-15T14:00:00.000Z').getTime();
    const remind = new Date('2026-06-14T09:00:00.000Z').getTime();
    expect(isAppointmentReminderEligible(remind - 1000, slot, new Date(remind).toISOString())).toBe(false);
    expect(isAppointmentReminderEligible(remind + 1000, slot, new Date(remind).toISOString())).toBe(true);
    expect(isAppointmentReminderEligible(appt - 1000, slot, new Date(remind).toISOString())).toBe(true);
    expect(isAppointmentReminderEligible(appt + 1000, slot, new Date(remind).toISOString())).toBe(false);
  });

  it('falls back to next-24h window without reminderAt', () => {
    const appt = new Date('2026-06-15T14:00:00.000Z').getTime();
    const now = appt - 12 * 60 * 60 * 1000;
    expect(isAppointmentReminderEligible(now, slot, null)).toBe(true);
    expect(isAppointmentReminderEligible(appt + 1000, slot, null)).toBe(false);
    expect(isAppointmentReminderEligible(appt - 25 * 60 * 60 * 1000, slot, null)).toBe(false);
  });

  it('rejects past appointments', () => {
    const past = Date.now() - 86400000;
    expect(isAppointmentReminderEligible(Date.now(), new Date(past).toISOString() + '|x', null)).toBe(false);
  });
});
