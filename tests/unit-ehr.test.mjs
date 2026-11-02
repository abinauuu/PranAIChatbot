import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPickHospital = vi.fn();
const mockFhirRequest = vi.fn();
const mockFetch = vi.fn();

vi.mock('@/lib/ehr/fhirClient', () => ({
  pickHospital: mockPickHospital,
  fhirRequest: mockFhirRequest,
}));

describe('ehr appointments unit', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('createEhrAppointment sends expected appointment resource', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', fhirBaseUrl: 'https://ehr.example.com/fhir' });
    mockFhirRequest.mockResolvedValue({ json: { id: 'appt-123' }, etag: 'W/"2"' });

    const { createEhrAppointment } = await import('@/lib/ehr/appointments.js');
    const out = await createEhrAppointment({
      hospitalId: 'h1',
      patientId: 'p1',
      patientName: 'Alice',
      doctorName: 'Dr Jones',
      providerId: 'pr-1',
      slotId: 'slot-1',
      slot: '2026-04-01T10:00:00Z | 10 AM',
      appointmentType: 'vaccination',
      urgency: 'urgent',
    });

    expect(out.appointmentId).toBe('appt-123');
    expect(mockFhirRequest).toHaveBeenCalledTimes(1);
    const [hosp, path, opts] = mockFhirRequest.mock.calls[0];
    expect(hosp.id).toBe('h1');
    expect(path).toBe('/Appointment');
    expect(opts.method).toBe('POST');
    expect(opts.body.resourceType).toBe('Appointment');
    expect(opts.body.status).toBe('booked');
    expect(opts.body.slot[0].reference).toBe('Slot/slot-1');
    expect(opts.body.participant[0].actor.reference).toBe('PractitionerRole/pr-1');
    expect(opts.body.participant[1].actor.reference).toBe('Patient/p1');
    expect(opts.body.priority.coding[0].system).toContain('v3-ActPriority');
    expect(opts.body.priority.coding[0].code).toBe('UR');
  });

  it('cancelEhrAppointment sends patch payload and If-Match', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', fhirBaseUrl: 'https://ehr.example.com/fhir' });
    mockFhirRequest.mockResolvedValue({ json: { status: 'cancelled' }, etag: 'W/"3"' });

    const { cancelEhrAppointment } = await import('@/lib/ehr/appointments.js');
    const out = await cancelEhrAppointment({
      hospitalId: 'h1',
      appointmentId: 'appt-9',
      etag: 'W/"2"',
    });

    expect(out.etag).toBe('W/"3"');
    const [, path, opts] = mockFhirRequest.mock.calls[0];
    expect(path).toBe('/Appointment/appt-9');
    expect(opts.method).toBe('PATCH');
    expect(opts.headers['If-Match']).toBe('W/"2"');
    expect(opts.headers['Content-Type']).toBe('application/json-patch+json');
    expect(JSON.parse(opts.body)[0]).toEqual({ op: 'replace', path: '/status', value: 'cancelled' });
  });
});

