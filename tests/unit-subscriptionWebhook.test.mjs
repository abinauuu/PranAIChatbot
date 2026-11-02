import { describe, it, expect } from 'vitest';
import { parseFhirSubscriptionBody } from '../lib/ehr/subscriptionWebhook.js';

describe('parseFhirSubscriptionBody', () => {
  it('reads flat hospitalId', () => {
    const p = parseFhirSubscriptionBody({ hospitalId: 'h1' });
    expect(p.hospitalId).toBe('h1');
  });

  it('maps subscription id via map', () => {
    const p = parseFhirSubscriptionBody(
      { parameter: [{ name: 'subscription', valueString: 'Subscription/sub-a' }] },
      { subscriptionMap: { wrong: 'hosp-z' } }
    );
    expect(p.subscriptionId).toBe('sub-a');
    expect(p.hospitalId).toBeNull();
    const p2 = parseFhirSubscriptionBody(
      { parameter: [{ name: 'subscription', valueString: 'Subscription/sub-a' }] },
      { subscriptionMap: { 'sub-a': 'hosp-z' } }
    );
    expect(p2.hospitalId).toBe('hosp-z');
  });

  it('extracts provider id from Slot.schedule in Bundle', () => {
    const p = parseFhirSubscriptionBody({
      resourceType: 'Bundle',
      entry: [
        {
          resource: {
            resourceType: 'Slot',
            start: '2026-04-12T10:00:00Z',
            schedule: { reference: 'Schedule/abc/_history/1' },
          },
        },
        {
          resource: {
            resourceType: 'Slot',
            start: '2026-04-12T11:00:00Z',
            schedule: { reference: 'PractitionerRole/pr-99' },
          },
        },
        {
          resource: {
            meta: {
              extension: [{ url: 'http://example.org/hospital', valueString: 'hosp-1' }],
            },
          },
        },
      ],
    });
    expect(p.hospitalId).toBe('hosp-1');
    expect(p.date).toBe('2026-04-12');
    expect(p.providerId).toBe('pr-99');
  });
});
