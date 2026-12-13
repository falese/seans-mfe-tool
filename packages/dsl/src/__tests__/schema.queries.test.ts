/**
 * `data.queries` — named BFF queries and the control-plane state keys that make
 * each one stale (ADR-132 §1). Refs #484.
 */
import { DataConfigSchema, DSLManifestSchema, QuerySpecSchema } from '../schema';

const sources = [{ name: 'Sim', handler: { openapi: { source: './specs/sim.yaml' } } }];

describe('QuerySpecSchema (ADR-132)', () => {
  it('accepts a name with exact and trailing-* refetchOn keys', () => {
    const spec = { name: 'shieldStatus', refetchOn: ['halcyon.dirty.shields', 'halcyon.alert.*'] };
    expect(QuerySpecSchema.parse(spec)).toEqual(spec);
  });

  it('requires at least one refetchOn key — a named query that nothing refreshes is not worth naming', () => {
    expect(QuerySpecSchema.safeParse({ name: 'q', refetchOn: [] }).success).toBe(false);
    expect(QuerySpecSchema.safeParse({ name: 'q' }).success).toBe(false);
  });

  it('rejects a name that is not an identifier', () => {
    for (const name of ['', '1q', 'shield status', 'shield-status']) {
      expect(QuerySpecSchema.safeParse({ name, refetchOn: ['a.b'] }).success).toBe(false);
    }
  });

  it('rejects refetchOn patterns outside the state-key grammar', () => {
    for (const key of ['halcyon.*.shields', 'halcyon.deck.{id}', '*', 'halcyon.']) {
      expect(QuerySpecSchema.safeParse({ name: 'q', refetchOn: [key] }).success).toBe(false);
    }
  });

  it('rejects unknown keys rather than stripping them', () => {
    expect(QuerySpecSchema.safeParse({ name: 'q', refetchOn: ['a.b'], document: '{ x }' }).success).toBe(false);
  });
});

describe('DataConfigSchema.queries', () => {
  it('is optional — existing data sections are unchanged', () => {
    const parsed = DataConfigSchema.parse({ sources });
    expect(parsed.queries).toBeUndefined();
  });

  it('rejects duplicate query names', () => {
    const result = DataConfigSchema.safeParse({
      sources,
      queries: [
        { name: 'contacts', refetchOn: ['halcyon.dirty.contacts'] },
        { name: 'contacts', refetchOn: ['halcyon.dirty.sensors'] },
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toMatch(/duplicate query name "contacts"/);
    }
  });

  it('flows through the full manifest schema', () => {
    const manifest = DSLManifestSchema.parse({
      name: 'halcyon-tactical',
      version: '0.1.0',
      type: 'remote',
      language: 'typescript',
      capabilities: [{ TacticalPlot: { type: 'domain' } }],
      data: { sources, queries: [{ name: 'contacts', refetchOn: ['halcyon.dirty.contacts'] }] },
    });
    expect(manifest.data?.queries).toEqual([{ name: 'contacts', refetchOn: ['halcyon.dirty.contacts'] }]);
  });
});
