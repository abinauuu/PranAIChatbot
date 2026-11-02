import { describe, it, expect } from 'vitest';
import { buildPatientBookingPath } from '../lib/bookingDeepLink.js';
import { filterHospitalsByLocationQuery } from '../lib/workflows/searchProvidersExecution.js';

describe('buildPatientBookingPath', () => {
  it('builds specialty and prefDoctorName query', () => {
    const p = buildPatientBookingPath({
      specialtySlug: 'cardiologist',
      prefDoctorName: 'Dr. Jane Doe',
      from: 'chat',
    });
    expect(p).toContain('/patient/appointments/book?');
    expect(p).toContain('specialty=cardiologist');
    expect(p).toContain('prefDoctorName=');
    expect(p).toContain('from=chat');
  });
});

describe('filterHospitalsByLocationQuery', () => {
  it('returns all when query empty', () => {
    const hs = [{ id: 'a', name: 'Main', city: 'Boston', region: 'MA' }];
    expect(filterHospitalsByLocationQuery(hs, '')).toEqual(hs);
  });

  it('matches city substring', () => {
    const hs = [
      { id: '1', name: 'East Hospital', city: 'Austin', region: 'TX' },
      { id: '2', name: 'West Clinic', city: 'Dallas', region: 'TX' },
    ];
    expect(filterHospitalsByLocationQuery(hs, 'austin')).toEqual([hs[0]]);
  });
});

describe('userMessageImpliesSchedulingIntent', () => {
  it('detects cardiologist query', async () => {
    const { userMessageImpliesSchedulingIntent } = await import('../lib/chat/schedulingIntent.js');
    expect(userMessageImpliesSchedulingIntent('Any cardiologists available next Tuesday?')).toBe(true);
  });

  it('returns false for empty', async () => {
    const { userMessageImpliesSchedulingIntent } = await import('../lib/chat/schedulingIntent.js');
    expect(userMessageImpliesSchedulingIntent('')).toBe(false);
  });

  it('detects booking intent with appointment typo and cardio shorthand', async () => {
    const { userMessageImpliesSchedulingIntent } = await import('../lib/chat/schedulingIntent.js');
    expect(
      userMessageImpliesSchedulingIntent('book an appointent with a cardio for today')
    ).toBe(true);
  });
});
