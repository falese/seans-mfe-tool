/**
 * Tests for BaseMFE.doQuery() default implementation.
 *
 * Verifies that the base class dispatches to the BFF endpoint using
 * context.inputs.document + variables, forwards JWT, and resolves the
 * BFF URL from deps.bffUrl → BFF_URL env → manifest.data.serve.endpoint.
 */

import { BaseMFE } from '../base-mfe';
import type { Context, QueryInput } from '../context';
import type {
  LoadResult,
  RenderResult,
  HealthResult,
  DescribeResult,
  SchemaResult,
  EmitResult,
  ControlPlaneStateResult,
} from '../base-mfe';

// Minimal concrete subclass — only overrides the abstract methods that remain abstract.
class TestMFE extends BaseMFE {
  protected async doLoad(_ctx: Context): Promise<LoadResult> {
    return { status: 'loaded', timestamp: new Date() };
  }
  protected async doRender(_ctx: Context): Promise<RenderResult> {
    return { status: 'rendered', timestamp: new Date() };
  }
  protected async doRefresh(_ctx: Context): Promise<void> {}
  protected async doAuthorizeAccess(_ctx: Context): Promise<boolean> { return true; }
  protected async doHealth(_ctx: Context): Promise<HealthResult> {
    return { status: 'healthy', checks: [], timestamp: new Date() };
  }
  protected async doDescribe(_ctx: Context): Promise<DescribeResult> {
    return { name: 'test', version: '1.0.0', type: 'bff', capabilities: [], manifest: this.manifest };
  }
  protected async doSchema(_ctx: Context): Promise<SchemaResult> {
    return { schema: '{}', format: 'json' };
  }
  protected async doEmit(_ctx: Context): Promise<EmitResult> {
    return { emitted: true };
  }
  protected async doUpdateControlPlaneState(_ctx: Context): Promise<ControlPlaneStateResult> {
    return { acknowledged: true, correlationId: 'test' };
  }
}

const BASE_MANIFEST = {
  name: 'test-mfe',
  version: '1.0.0',
  type: 'bff',
  language: 'typescript',
} as const;

function makeContext(inputs?: QueryInput, extra?: Partial<Context>): Context {
  return {
    requestId: 'req-test',
    timestamp: new Date(),
    inputs: inputs as Record<string, unknown> | undefined,
    ...extra,
  };
}

describe('BaseMFE.doQuery() — default BFF dispatch', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    delete process.env['BFF_URL'];
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends a POST to deps.bffUrl with document and variables', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { hello: 'world' } }),
    });

    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://localhost:4000/graphql' });
    const ctx = makeContext({ document: '{ hello }', variables: { id: '1' } });
    const result = await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/graphql',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ query: '{ hello }', variables: { id: '1' } }),
      }),
    );
    expect(result).toEqual({ data: { hello: 'world' }, errors: undefined });
  });

  it('forwards context.jwt as Authorization header', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: {} }),
    });

    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' });
    const ctx = makeContext({ document: '{ me }' }, { jwt: 'my-token' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    const [, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((opts.headers as Record<string, string>)['Authorization']).toBe('Bearer my-token');
  });

  it('returns { data, errors } on success', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { user: { id: '42' } } }),
    });

    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' });
    const ctx = makeContext({ document: 'query { user { id } }' });
    const result = await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(result).toEqual({ data: { user: { id: '42' } }, errors: undefined });
  });

  it('returns { data: null, errors } when HTTP response is not ok', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable' });

    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' });
    const ctx = makeContext({ document: '{ hello }' });
    const result = await (mfe as unknown as { doQuery: (c: Context) => Promise<{ data: unknown; errors: unknown[] }> }).doQuery(ctx);

    expect(result.data).toBeNull();
    expect((result.errors as Array<{ message: string }>)[0].message).toMatch(/BFF request failed: 503/);
  });

  it('marks a declared query with X-SMT-Query, so the BFF does not cache it (ADR-133)', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: {} }) });
    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(
      makeContext({ name: 'plot', document: '{ hello }' }),
    );
    const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string> };
    expect(init.headers['X-SMT-Query']).toBe('plot');
  });

  it('sends no X-SMT-Query for an unnamed query, which stays cacheable (ADR-133)', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: {} }) });
    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(
      makeContext({ document: '{ hello }' }),
    );
    const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string> };
    expect(init.headers).not.toHaveProperty('X-SMT-Query');
  });

  it('forwards context.requestId as X-Request-ID, which the BFF uses for correlation (ADR-106 §3)', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: {} }) });
    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(
      makeContext({ document: '{ hello }' }, { requestId: 'req-42' }),
    );
    const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string> };
    expect(init.headers['X-Request-ID']).toBe('req-42');
  });

  // ADR-106: the envelope stays, and a transport failure inside it is typed.
  describe('typed transport errors (ADR-106)', () => {
    type Errs = Array<{ message: string; path?: string[]; type?: string; retryable?: boolean; status?: number }>;
    const run = async (): Promise<{ data: unknown; errors?: Errs }> =>
      (new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' }) as unknown as {
        doQuery: (c: Context) => Promise<{ data: unknown; errors?: Errs }>;
      }).doQuery(makeContext({ document: '{ hello }' }));

    it('marks a 503 as a retryable network error, with its status', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable' });
      const result = await run();
      expect(result.data).toBeNull();
      expect(result.errors).toEqual([
        { message: 'BFF request failed: 503 Service Unavailable', type: 'network', retryable: true, status: 503 },
      ]);
    });

    it('marks a 404 as not retryable — a misconfigured endpoint does not recover', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false, status: 404, statusText: 'Not Found' });
      const [err] = (await run()).errors ?? [];
      expect(err).toMatchObject({ type: 'business', retryable: false, status: 404 });
    });

    it('answers a fetch that never got a response in the envelope, instead of throwing', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const result = await run();
      expect(result.data).toBeNull();
      expect(result.errors).toEqual([
        { message: 'BFF request failed: Failed to fetch', type: 'network', retryable: true, status: 0 },
      ]);
    });

    it('leaves GraphQL errors in a 2xx untyped — they are not transport failures', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: null, errors: [{ message: 'field not found', path: ['hello'] }] }),
      });
      const result = await run();
      expect(result.errors).toEqual([{ message: 'field not found', path: ['hello'] }]);
    });
  });

  it('throws ValidationError when context.inputs.document is missing', async () => {
    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://bff/graphql' });
    const ctx = makeContext(undefined);

    await expect(
      (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx),
    ).rejects.toThrow(/document is required/);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to BFF_URL env var when deps.bffUrl is not set', async () => {
    process.env['BFF_URL'] = 'http://env-bff/graphql';
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: {} }),
    });

    const mfe = new TestMFE(BASE_MANIFEST);
    const ctx = makeContext({ document: '{ hello }' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(fetchMock).toHaveBeenCalledWith('http://env-bff/graphql', expect.anything());
  });

  it('derives absolute URL from manifest.endpoint + data.serve.endpoint', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: {} }),
    });

    const manifestWithEndpoint = {
      ...BASE_MANIFEST,
      endpoint: 'http://localhost:3001',
      data: { sources: [], serve: { endpoint: '/graphql', playground: true } },
    };

    const mfe = new TestMFE(manifestWithEndpoint as unknown as typeof BASE_MANIFEST);
    const ctx = makeContext({ document: '{ hello }' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3001/graphql', expect.anything());
  });

  it('falls back to manifest data.serve.endpoint (relative) when no endpoint field', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: {} }),
    });

    const manifestWithServe = {
      ...BASE_MANIFEST,
      data: { sources: [], serve: { endpoint: '/api/graphql', playground: false } },
    };

    const mfe = new TestMFE(manifestWithServe as unknown as typeof BASE_MANIFEST);
    const ctx = makeContext({ document: '{ hello }' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(fetchMock).toHaveBeenCalledWith('/api/graphql', expect.anything());
  });

  it('context.inputs.bffUrl takes priority over everything else', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { pets: [] } }),
    });

    const mfe = new TestMFE(BASE_MANIFEST, { bffUrl: 'http://wrong-url/graphql' });
    const ctx = makeContext({
      document: '{ listPets { id } }',
      bffUrl: 'http://localhost:3001/graphql',
    });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3001/graphql', expect.anything());
  });

  it('falls back to /graphql when a data: section is present but no endpoint/override', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: {} }),
    });

    // A data: section means a BFF exists; with no endpoint/serve/override the
    // last-resort relative '/graphql' path is still dialed.
    const manifestWithBareData = { ...BASE_MANIFEST, data: { sources: [] } };
    const mfe = new TestMFE(manifestWithBareData as unknown as typeof BASE_MANIFEST);
    const ctx = makeContext({ document: '{ hello }' });
    await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(fetchMock).toHaveBeenCalledWith('/graphql', expect.anything());
  });

  // ADR-070 — uniform no-data contract.
  it('returns { data: null } and does not fetch when the manifest has no data: section', async () => {
    const mfe = new TestMFE(BASE_MANIFEST); // no data:, no deps.bffUrl, no BFF_URL
    const ctx = makeContext({ document: '{ hello }' });
    const result = await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(result).toEqual({ data: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('an explicit bffUrl override still queries even with no data: section', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ data: { ok: 1 } }) });

    const mfe = new TestMFE(BASE_MANIFEST); // no data: section
    const ctx = makeContext({ document: '{ ok }', bffUrl: 'http://override/graphql' });
    const result = await (mfe as unknown as { doQuery: (c: Context) => Promise<unknown> }).doQuery(ctx);

    expect(fetchMock).toHaveBeenCalledWith('http://override/graphql', expect.anything());
    expect(result).toEqual({ data: { ok: 1 }, errors: undefined });
  });
});
