import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockCacheGetMeta, mockCacheSet, mockCacheDel, mockFhirFetch, mockGetConfiguredHospitals, mockPickHospital } =
  vi.hoisted(() => ({
    mockCacheGetMeta: vi.fn(),
    mockCacheSet: vi.fn(),
    mockCacheDel: vi.fn(),
    mockFhirFetch: vi.fn(),
    mockGetConfiguredHospitals: vi.fn(),
    mockPickHospital: vi.fn(),
  }));

vi.mock('@/lib/ehr/cache', () => ({
  cacheGetMeta: mockCacheGetMeta,
  cacheSet: mockCacheSet,
  cacheDel: mockCacheDel,
}));

vi.mock('@/lib/ehr/fhirClient', () => ({
  fhirFetch: mockFhirFetch,
  getConfiguredHospitals: mockGetConfiguredHospitals,
  pickHospital: mockPickHospital,
}));

describe('ehr availability helpers', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('listHospitals returns configured id/name', async () => {
    mockCacheGetMeta.mockReturnValue(null);
    mockGetConfiguredHospitals.mockReturnValue([
      { id: 'h1', name: 'Hospital 1', fhirBaseUrl: 'https://x' },
      { id: 'h2', name: 'Hospital 2', fhirBaseUrl: 'https://y' },
    ]);
    const { listHospitals } = await import('@/lib/ehr/availability');
    const out = await listHospitals();
    expect(out).toEqual([
      { id: 'h1', name: 'Hospital 1' },
      { id: 'h2', name: 'Hospital 2' },
    ]);
    expect(mockCacheSet).toHaveBeenCalledTimes(1);
  });

  it('listHospitals uses cache hit', async () => {
    mockCacheGetMeta.mockReturnValue({
      value: [{ id: 'hc', name: 'Cached' }],
      expiresAt: Date.now() + 60_000,
      ageMs: 10,
      staleInMs: 59_990,
    });
    const { listHospitals } = await import('@/lib/ehr/availability');
    const out = await listHospitals();
    expect(out).toEqual([{ id: 'hc', name: 'Cached' }]);
    expect(mockGetConfiguredHospitals).not.toHaveBeenCalled();
  });

  it('listProviders returns empty when hospital unknown', async () => {
    mockPickHospital.mockReturnValue(null);
    const { listProviders } = await import('@/lib/ehr/availability');
    const out = await listProviders({ hospitalId: 'unknown' });
    expect(out).toEqual({ hospital: null, providers: [] });
  });

  it('listProviders returns cached providers', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue({
      value: [{ id: 'p1', name: 'Cached Provider' }],
      expiresAt: Date.now() + 1000,
      ageMs: 0,
      staleInMs: 1000,
    });
    const { listProviders } = await import('@/lib/ehr/availability');
    const out = await listProviders({ hospitalId: 'h1', specialty: 'cardiology' });
    expect(out).toEqual({
      hospital: { id: 'h1', name: 'Hosp' },
      providers: [{ id: 'p1', name: 'Cached Provider' }],
    });
  });

  it('listProviders maps PractitionerRole bundle', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({
      entry: [
        {
          resource: {
            resourceType: 'PractitionerRole',
            id: 'role-1',
            practitioner: { reference: 'Practitioner/123', display: 'Dr Ada' },
            specialty: [{ text: 'Oncology' }],
          },
        },
      ],
    });
    const { listProviders } = await import('@/lib/ehr/availability');
    const out = await listProviders({ hospitalId: 'h1', specialty: 'oncology' });
    expect(out.providers[0]).toMatchObject({
      id: 'role-1',
      practitionerId: '123',
      name: 'Dr Ada',
      specialty: 'Oncology',
    });
  });

  it('listProviders filters rows without id', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({
      entry: [{ resource: { resourceType: 'PractitionerRole', practitioner: {} } }],
    });
    const { listProviders } = await import('@/lib/ehr/availability');
    const out = await listProviders({ hospitalId: 'h1' });
    expect(out.providers).toEqual([]);
  });

  it('listSlots returns empty when hospital unknown', async () => {
    mockPickHospital.mockReturnValue(null);
    const { listSlots } = await import('@/lib/ehr/availability');
    const out = await listSlots({ hospitalId: 'x', providerId: 'p1' });
    expect(out.hospital).toBeNull();
    expect(out.slots).toEqual([]);
    expect(out.cache.hit).toBe(false);
  });

  it('listSlots returns empty when provider missing', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    const { listSlots } = await import('@/lib/ehr/availability');
    const out = await listSlots({ hospitalId: 'h1', providerId: '' });
    expect(out).toMatchObject({
      hospital: { id: 'h1', name: 'Hosp' },
      slots: [],
    });
    expect(out.cache.hit).toBe(false);
  });

  it('listSlots uses cache hit', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue({
      value: [{ id: 's1', start: '2026-01-01T10:00:00Z' }],
      expiresAt: Date.now() + 5000,
      ageMs: 100,
      staleInMs: 4900,
    });
    const { listSlots } = await import('@/lib/ehr/availability');
    const out = await listSlots({ hospitalId: 'h1', providerId: 'p1', date: '2026-01-01' });
    expect(out.slots).toHaveLength(1);
    expect(out.cache.hit).toBe(true);
    expect(mockFhirFetch).not.toHaveBeenCalled();
  });

  it('listSlots maps Slot bundle into response rows', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({
      entry: [
        {
          resource: {
            resourceType: 'Slot',
            id: 'slot-1',
            start: '2026-04-01T10:00:00Z',
            end: '2026-04-01T10:30:00Z',
          },
        },
      ],
    });
    const { listSlots } = await import('@/lib/ehr/availability');
    const out = await listSlots({ hospitalId: 'h1', providerId: 'p1', date: '2026-04-01' });
    expect(out.slots[0]).toMatchObject({
      id: 'slot-1',
      start: '2026-04-01T10:00:00Z',
      end: '2026-04-01T10:30:00Z',
    });
    expect(out.cache.hit).toBe(false);
  });

  it('listSlots filters invalid slot rows', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({
      entry: [{ resource: { resourceType: 'Slot', id: null, start: '2026-04-01T10:00:00Z' } }],
    });
    const { listSlots } = await import('@/lib/ehr/availability');
    const out = await listSlots({ hospitalId: 'h1', providerId: 'p1', date: '2026-04-01' });
    expect(out.slots).toEqual([]);
  });

  it('listSlots retries with Practitioner actor when first query fails', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch
      .mockRejectedValueOnce(new Error('role query unsupported'))
      .mockResolvedValueOnce({
        entry: [
          {
            resource: {
              resourceType: 'Slot',
              id: 'slot-2',
              start: '2026-04-01T11:00:00Z',
              end: '2026-04-01T11:30:00Z',
            },
          },
        ],
      });
    const { listSlots } = await import('@/lib/ehr/availability');
    const out = await listSlots({ hospitalId: 'h1', providerId: 'p9', date: '2026-04-01' });
    expect(out.slots[0].id).toBe('slot-2');
    expect(mockFhirFetch).toHaveBeenCalledTimes(2);
  });

  it('listSlots bypassCache clears key before fetch', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue({
      value: [{ id: 'stale' }],
      expiresAt: Date.now() + 1000,
      ageMs: 0,
      staleInMs: 1000,
    });
    mockFhirFetch.mockResolvedValue({
      entry: [
        {
          resource: {
            resourceType: 'Slot',
            id: 'fresh',
            start: '2026-04-01T12:00:00Z',
            end: '2026-04-01T12:30:00Z',
          },
        },
      ],
    });
    const { listSlots } = await import('@/lib/ehr/availability');
    const out = await listSlots({ hospitalId: 'h1', providerId: 'p1', date: '2026-04-01', bypassCache: true });
    expect(mockCacheDel).toHaveBeenCalled();
    expect(out.slots[0].id).toBe('fresh');
    expect(out.cache.hit).toBe(false);
  });

  it('listProviders passes encoded specialty parameter', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({ entry: [] });
    const { listProviders } = await import('@/lib/ehr/availability');
    await listProviders({ hospitalId: 'h1', specialty: 'heart & lung' });
    const [, pathArg] = mockFhirFetch.mock.calls[0];
    expect(pathArg).toContain('specialty=heart%20%26%20lung');
  });

  it('listSlots includes date filters when date provided', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({ entry: [] });
    const { listSlots } = await import('@/lib/ehr/availability');
    await listSlots({ hospitalId: 'h1', providerId: 'p1', date: '2026-06-30' });
    const [, pathArg] = mockFhirFetch.mock.calls[0];
    expect(pathArg).toContain('start=ge2026-06-30T00%3A00%3A00Z');
    expect(pathArg).toContain('start=le2026-06-30T23%3A59%3A59Z');
  });

  it('listSlots omits date filters when date not provided', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({ entry: [] });
    const { listSlots } = await import('@/lib/ehr/availability');
    await listSlots({ hospitalId: 'h1', providerId: 'p1' });
    const [, pathArg] = mockFhirFetch.mock.calls[0];
    expect(pathArg.includes('start=ge')).toBe(false);
  });

  it('listProviders uses specialty fallback when role specialty missing', async () => {
    mockPickHospital.mockReturnValue({ id: 'h1', name: 'Hosp' });
    mockCacheGetMeta.mockReturnValue(null);
    mockFhirFetch.mockResolvedValue({
      entry: [
        {
          resource: {
            resourceType: 'PractitionerRole',
            practitioner: { reference: 'Practitioner/55', display: 'Dr Zed' },
          },
        },
      ],
    });
    const { listProviders } = await import('@/lib/ehr/availability');
    const out = await listProviders({ hospitalId: 'h1', specialty: 'cardio' });
    expect(out.providers[0].specialty).toBe('cardio');
  });
});
