import { resolveNeededMeshPluginsAndTransforms } from '../unified-generator';
import type { DSLManifest } from '@seans-mfe/dsl';

const baseManifest: DSLManifest = {
  name: 'demo-widget',
  version: '1.0.0',
  type: 'remote',
  language: 'typescript',
  capabilities: [],
} as unknown as DSLManifest;

describe('resolveNeededMeshPluginsAndTransforms', () => {
  it('defaults to responseCache + prometheus + namingConvention with no performance config', () => {
    const { neededPlugins, neededTransforms } = resolveNeededMeshPluginsAndTransforms(baseManifest);
    expect(neededPlugins.sort()).toEqual(['prometheus', 'responseCache']);
    expect(neededTransforms).toEqual(['namingConvention']);
  });

  it('drops responseCache when caching is explicitly disabled', () => {
    const manifest = { ...baseManifest, performance: { caching: { enabled: false } } } as DSLManifest;
    const { neededPlugins } = resolveNeededMeshPluginsAndTransforms(manifest);
    expect(neededPlugins).not.toContain('responseCache');
  });

  it('adds opentelemetry only when explicitly enabled', () => {
    const manifest = {
      ...baseManifest,
      performance: { observability: { opentelemetry: { enabled: true } } },
    } as DSLManifest;
    const { neededPlugins } = resolveNeededMeshPluginsAndTransforms(manifest);
    expect(neededPlugins).toContain('opentelemetry');
  });

  it('adds resolversComposition when the manifest declares custom transforms', () => {
    const manifest = { ...baseManifest, transforms: ['- someTransform: {}'] } as DSLManifest;
    const { neededTransforms } = resolveNeededMeshPluginsAndTransforms(manifest);
    expect(neededTransforms).toContain('resolversComposition');
  });

  it('adds hoistField when a data source declares one, so mesh build can find it', () => {
    const manifest = {
      ...baseManifest,
      data: {
        sources: [
          { name: 'ledger', handler: { openapi: { source: './specs/ledger.yaml' } }, transforms: [{ hoistField: [{ typeName: 'Query', pathConfig: ['listCharges', 'result'], newFieldName: 'charges' }] }] },
        ],
      },
    } as unknown as DSLManifest;
    expect(resolveNeededMeshPluginsAndTransforms(manifest).neededTransforms).toContain('hoistField');
    expect(resolveNeededMeshPluginsAndTransforms(baseManifest).neededTransforms).not.toContain('hoistField');
  });

  it('adds resolversComposition when the demo-mode mock switch is enabled (ADR-052)', () => {
    const manifest = {
      ...baseManifest,
      data: { sources: [], mockSwitch: { enabled: true } },
    } as unknown as DSLManifest;
    const { neededTransforms } = resolveNeededMeshPluginsAndTransforms(manifest);
    expect(neededTransforms).toContain('resolversComposition');
  });
});

// ADR-133: the responseCache plugin's `if:` is a JS expression Mesh evaluates
// against the request context. These run the generated text exactly as Mesh does.
import { responseCacheIf } from '../render-model';

describe('responseCacheIf (ADR-133)', () => {
  const evaluate = (expr: string, headers: unknown): boolean =>
    // Mesh's own evaluation: new Function('context', `return ${if}`)(context).
    new Function('context', `return ${expr}`)({ headers }) as boolean;
  const webHeaders = (entries: Record<string, string>) => ({
    get: (n: string) => entries[n.toLowerCase()] ?? null,
  });

  it('is absent when nothing bypasses the cache', () => {
    expect(responseCacheIf([])).toBeNull();
  });

  it('bypasses the cache for a marked request, with headers as a plain object (mesh-context.js)', () => {
    const expr = responseCacheIf(['x-smt-query']) as string;
    expect(evaluate(expr, { 'x-smt-query': 'plot' })).toBe(false);
    expect(evaluate(expr, { 'x-request-id': 'r1' })).toBe(true);
  });

  it('bypasses the cache for a marked request, with WHATWG headers', () => {
    const expr = responseCacheIf(['x-smt-query']) as string;
    expect(evaluate(expr, webHeaders({ 'x-smt-query': 'plot' }))).toBe(false);
    expect(evaluate(expr, webHeaders({}))).toBe(true);
  });

  it('keeps the cache on when the context has no headers at all', () => {
    expect(evaluate(responseCacheIf(['x-smt-query']) as string, undefined)).toBe(true);
  });

  it('bypasses for any of several headers (the mock switch’s x-bff-mode, ADR-052)', () => {
    const expr = responseCacheIf(['x-bff-mode', 'x-smt-query']) as string;
    expect(evaluate(expr, { 'x-bff-mode': 'mock' })).toBe(false);
    expect(evaluate(expr, { 'x-smt-query': 'plot' })).toBe(false);
    expect(evaluate(expr, {})).toBe(true);
  });

  it('is a single line with no double quotes, so it embeds in a YAML double-quoted scalar', () => {
    const expr = responseCacheIf(['x-bff-mode', 'x-smt-query']) as string;
    expect(expr).not.toMatch(/["\n]/);
  });
});
