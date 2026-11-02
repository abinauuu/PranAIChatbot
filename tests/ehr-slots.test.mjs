import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFhirFetch, mockPickHospital } = vi.hoisted(() => ({
  mockFhirFetch: vi.fn(),
  mockPickHospital: vi.fn(),
}));

vi.mock('@/lib/ehr/fhirClient', () => ({
  fhirFetch: mockFhirFetch,
  pickHospital: mockPickHospital,
}));

describe('verifyEhrSlotForBooking', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('rejects when hospital or slot id missing', async () => {
    const { verifyEhrSlotForBooking } = await import('@/lib/ehr/slots');
    const a = await verifyEhrSlotForBooking({ hospitalId: '', slotId: 's1', slot: 'x' });
    expect(a.ok).toBe(false);
  });

  it('rejects unknown hospital', async () => {
    mockPickHospital.mockReturnValue(null);
    const { verifyEhrSlotForBooking } = await import('@/lib/ehr/slots');
    const a = await verifyEhrSlotForBooking({ hospitalId: 'h1', slotId: 's1', slot: '2026-01-01T10:00:00Z | x' });
    expect(a.ok).toBe(false);
    expect(a.code).toBe('SLOT_UNAVAILABLE');
  });

  it('accepts free slot with matching start', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', fhirBaseUrl: 'https://fhir.example/fhir' });
    mockFhirFetch.mockResolvedValue({
      resourceType: 'Slot',
      id: 's1',
      status: 'free',
      start: '2026-01-01T10:00:00.000Z',
      end: '2026-01-01T10:30:00.000Z',
    });
    const { verifyEhrSlotForBooking } = await import('@/lib/ehr/slots');
    const a = await verifyEhrSlotForBooking({
      hospitalId: 'h1',
      slotId: 's1',
      slot: '2026-01-01T10:00:00Z | label',
    });
    expect(a.ok).toBe(true);
  });

  it('rejects non-free status', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', fhirBaseUrl: 'https://fhir.example/fhir' });
    mockFhirFetch.mockResolvedValue({
      resourceType: 'Slot',
      id: 's1',
      status: 'busy',
      start: '2026-01-01T10:00:00Z',
    });
    const { verifyEhrSlotForBooking } = await import('@/lib/ehr/slots');
    const a = await verifyEhrSlotForBooking({
      hospitalId: 'h1',
      slotId: 's1',
      slot: '2026-01-01T10:00:00Z | x',
    });
    expect(a.ok).toBe(false);
    expect(a.code).toBe('SLOT_UNAVAILABLE');
  });

  it('maps 404 to SLOT_NOT_FOUND', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', fhirBaseUrl: 'https://fhir.example/fhir' });
    const err = new Error('gone');
    err.status = 404;
    mockFhirFetch.mockRejectedValue(err);
    const { verifyEhrSlotForBooking } = await import('@/lib/ehr/slots');
    const a = await verifyEhrSlotForBooking({ hospitalId: 'h1', slotId: 's1', slot: 'x' });
    expect(a.ok).toBe(false);
    expect(a.code).toBe('SLOT_NOT_FOUND');
  });
});
