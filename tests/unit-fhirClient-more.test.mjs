import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('fhirClient config parsing and hospital selection', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    delete process.env.EHR_HOSPITALS_JSON;
  });

  it('returns empty list when env missing', async () => {
    const { getConfiguredHospitals } = await import('@/lib/ehr/fhirClient');
    expect(getConfiguredHospitals()).toEqual([]);
  });

  it('returns empty list for invalid JSON', async () => {
    process.env.EHR_HOSPITALS_JSON = '{bad';
    const { getConfiguredHospitals } = await import('@/lib/ehr/fhirClient');
    expect(getConfiguredHospitals()).toEqual([]);
  });

  it('returns empty list when JSON is not array', async () => {
    process.env.EHR_HOSPITALS_JSON = JSON.stringify({ id: 'h1' });
    const { getConfiguredHospitals } = await import('@/lib/ehr/fhirClient');
    expect(getConfiguredHospitals()).toEqual([]);
  });

  it('normalizes and filters invalid hospital rows', async () => {
    process.env.EHR_HOSPITALS_JSON = JSON.stringify([
      { id: ' h1 ', name: ' Hosp ', fhirBaseUrl: 'https://ehr.example.com/fhir///' },
      { id: '', name: 'NoId', fhirBaseUrl: 'https://x' },
      { id: 'h2', name: '', fhirBaseUrl: 'https://x' },
    ]);
    const { getConfiguredHospitals } = await import('@/lib/ehr/fhirClient');
    expect(getConfiguredHospitals()).toEqual([
      {
        id: 'h1',
        name: 'Hosp',
        fhirBaseUrl: 'https://ehr.example.com/fhir',
        auth: null,
      },
    ]);
  });

  it('pickHospital returns null for unknown id', async () => {
    process.env.EHR_HOSPITALS_JSON = JSON.stringify([
      { id: 'h1', name: 'Hosp', fhirBaseUrl: 'https://ehr.example.com/fhir' },
    ]);
    const { pickHospital } = await import('@/lib/ehr/fhirClient');
    expect(pickHospital('h2')).toBeNull();
  });

  it('pickHospital trims incoming id', async () => {
    process.env.EHR_HOSPITALS_JSON = JSON.stringify([
      { id: 'h1', name: 'Hosp', fhirBaseUrl: 'https://ehr.example.com/fhir' },
    ]);
    const { pickHospital } = await import('@/lib/ehr/fhirClient');
    expect(pickHospital(' h1 ')?.name).toBe('Hosp');
  });
});

describe('fhirClient request behavior', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it('fhirFetch throws CONFIG when hospital has no base URL', async () => {
    const { fhirFetch } = await import('@/lib/ehr/fhirClient');
    await expect(fhirFetch({}, '/Appointment')).rejects.toMatchObject({ code: 'CONFIG' });
  });

  it('fhirFetch includes bearer auth header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ resourceType: 'Bundle' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fhirFetch } = await import('@/lib/ehr/fhirClient');
    await fhirFetch(
      { fhirBaseUrl: 'https://ehr.example.com/fhir', auth: { type: 'bearer', token: 'tok' } },
      '/Patient?_count=1'
    );
    const [, opts] = fetchMock.mock.calls[0];
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });

  it('fhirFetch throws FHIR with status on non-2xx', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Server',
        text: async () => 'boom',
      })
    );
    const { fhirFetch } = await import('@/lib/ehr/fhirClient');
    await expect(
      fhirFetch({ fhirBaseUrl: 'https://ehr.example.com/fhir' }, '/Patient')
    ).rejects.toMatchObject({ code: 'FHIR', status: 500 });
  });

  it('fhirRequest omits body for GET', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fhirRequest } = await import('@/lib/ehr/fhirClient');
    await fhirRequest({ fhirBaseUrl: 'https://ehr.example.com/fhir' }, '/Appointment', {
      method: 'GET',
      body: { ignored: true },
    });
    const [, opts] = fetchMock.mock.calls[0];
    expect(opts.body).toBeUndefined();
  });

  it('fhirRequest stringifies object body for POST', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: { get: () => null },
      json: async () => ({ id: 'a1' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fhirRequest } = await import('@/lib/ehr/fhirClient');
    await fhirRequest({ fhirBaseUrl: 'https://ehr.example.com/fhir' }, '/Appointment', {
      method: 'POST',
      body: { resourceType: 'Appointment' },
    });
    const [, opts] = fetchMock.mock.calls[0];
    expect(opts.body).toBe(JSON.stringify({ resourceType: 'Appointment' }));
  });

  it('fhirRequest returns null json on 204', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 204,
        headers: { get: () => 'W/"2"' },
      })
    );
    const { fhirRequest } = await import('@/lib/ehr/fhirClient');
    const out = await fhirRequest({ fhirBaseUrl: 'https://ehr.example.com/fhir' }, '/Appointment/a1', {
      method: 'DELETE',
    });
    expect(out).toEqual({ json: null, etag: 'W/"2"' });
  });

  it('fhirRequest merges extra headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({}),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fhirRequest } = await import('@/lib/ehr/fhirClient');
    await fhirRequest({ fhirBaseUrl: 'https://ehr.example.com/fhir' }, '/x', {
      method: 'PATCH',
      headers: { 'If-Match': 'W/"1"' },
      body: [],
    });
    const [, opts] = fetchMock.mock.calls[0];
    expect(opts.headers['If-Match']).toBe('W/"1"');
  });

  it('fhirRequest throws FHIR error with etag', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        statusText: 'Conflict',
        headers: { get: () => 'W/"3"' },
        text: async () => 'conflict',
      })
    );
    const { fhirRequest } = await import('@/lib/ehr/fhirClient');
    await expect(
      fhirRequest({ fhirBaseUrl: 'https://ehr.example.com/fhir' }, '/x', { method: 'PATCH', body: [] })
    ).rejects.toMatchObject({ code: 'FHIR', status: 409, etag: 'W/"3"' });
  });

  it('client_credentials mode fetches token then resource', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: 'oauth-token' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ resourceType: 'Bundle' }),
      });
    vi.stubGlobal('fetch', fetchMock);
    const { fhirFetch } = await import('@/lib/ehr/fhirClient');
    await fhirFetch(
      {
        fhirBaseUrl: 'https://ehr.example.com/fhir',
        auth: {
          type: 'client_credentials',
          tokenUrl: 'https://auth.example.com/token',
          clientId: 'cid',
          clientSecret: 'sec',
          scope: 'system/*.read',
        },
      },
      '/Patient'
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, secondOpts] = fetchMock.mock.calls[1];
    expect(secondOpts.headers.Authorization).toBe('Bearer oauth-token');
  });

  it('client_credentials throws AUTH on failed token request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        text: async () => 'bad client',
      })
    );
    const { fhirFetch } = await import('@/lib/ehr/fhirClient');
    await expect(
      fhirFetch(
        {
          fhirBaseUrl: 'https://ehr.example.com/fhir',
          auth: {
            type: 'client_credentials',
            tokenUrl: 'https://auth.example.com/token',
            clientId: 'cid',
            clientSecret: 'bad',
          },
        },
        '/Patient'
      )
    ).rejects.toMatchObject({ code: 'AUTH' });
  });

  it('client_credentials throws AUTH when access_token missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ token_type: 'bearer' }),
      })
    );
    const { fhirFetch } = await import('@/lib/ehr/fhirClient');
    await expect(
      fhirFetch(
        {
          fhirBaseUrl: 'https://ehr.example.com/fhir',
          auth: {
            type: 'client_credentials',
            tokenUrl: 'https://auth.example.com/token',
            clientId: 'cid',
            clientSecret: 'sec',
          },
        },
        '/Patient'
      )
    ).rejects.toMatchObject({ code: 'AUTH' });
  });
});
