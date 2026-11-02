import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetConfiguredHospitals = vi.fn();
const mockPickHospital = vi.fn();
const mockFhirFetch = vi.fn();
const mockReadDB = vi.fn();
const mockWriteDB = vi.fn();

vi.mock('@/lib/ehr/fhirClient', () => ({
  getConfiguredHospitals: mockGetConfiguredHospitals,
  pickHospital: mockPickHospital,
  fhirFetch: mockFhirFetch,
}));

vi.mock('@/lib/db', () => ({
  readDB: mockReadDB,
  writeDB: mockWriteDB,
  generateId: vi.fn(() => 'gen-id'),
}));

describe('syncEhrAppointments reconciliation', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockGetConfiguredHospitals.mockReturnValue([
      { id: 'h1', name: 'Hospital One', fhirBaseUrl: 'https://ehr.example.com/fhir' },
    ]);
    mockPickHospital.mockReturnValue({ id: 'h1', fhirBaseUrl: 'https://ehr.example.com/fhir' });
  });

  it('creates local rows for new EHR appointments', async () => {
    mockReadDB
      .mockResolvedValueOnce({}) // sync state
      .mockResolvedValueOnce([]); // appointments
    mockFhirFetch.mockResolvedValueOnce({
      entry: [
        {
          resource: {
            resourceType: 'Appointment',
            id: 'ehr-appt-1',
            status: 'booked',
            start: '2026-04-01T10:00:00Z',
            participant: [
              { actor: { reference: 'Patient/p1', display: 'Alice' } },
              { actor: { reference: 'PractitionerRole/pr1' } },
            ],
          },
        },
      ],
    });

    const { syncEhrAppointments } = await import('@/lib/ehr/appointmentsIngest.js');
    const out = await syncEhrAppointments();
    expect(out.ok).toBe(true);
    expect(out.created).toBe(1);
    expect(mockWriteDB).toHaveBeenCalled();
    const writeAppts = mockWriteDB.mock.calls.find((c) => c[0] === 'appointments.json');
    expect(writeAppts[1][0].source).toBe('ehr');
    expect(writeAppts[1][0].ehr.appointmentId).toBe('ehr-appt-1');
  });

  it('updates existing rows and maps cancelled status', async () => {
    mockReadDB
      .mockResolvedValueOnce({ h1: { lastSyncedAt: '2026-04-01T00:00:00Z' } })
      .mockResolvedValueOnce([
        {
          id: 'local-1',
          patientId: 'p1',
          slot: '2026-04-01T10:00:00Z | 10:00',
          ehr: { hospitalId: 'h1', appointmentId: 'ehr-appt-1' },
          status: 'Booked',
        },
      ]);
    mockFhirFetch.mockResolvedValueOnce({
      entry: [
        {
          resource: {
            resourceType: 'Appointment',
            id: 'ehr-appt-1',
            status: 'cancelled',
            start: '2026-04-02T11:00:00Z',
          },
        },
      ],
    });

    const { syncEhrAppointments } = await import('@/lib/ehr/appointmentsIngest.js');
    const out = await syncEhrAppointments();
    expect(out.updated).toBe(1);
    const writeAppts = mockWriteDB.mock.calls.find((c) => c[0] === 'appointments.json');
    expect(writeAppts[1][0].status).toBe('Cancelled');
    expect(writeAppts[1][0].slot).toContain('2026-04-02T11:00:00Z');
  });
});

