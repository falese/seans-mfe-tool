/**
 * `bff-mesh-commonjs` — a BFF MFE's root tsconfig must not ask `mesh build` for
 * ESM artifacts (ADR-082, ADR-132).
 *
 * `mesh build` reads tsconfig.json: a `compilerOptions.module` starting "es"
 * makes it write `.mesh/index.ts` as ESM with top-level await. The generated
 * server is CommonJS and requires `./.mesh`, so the BFF cannot start — under
 * ts-node locally ("exports is not defined in ES module scope") and in the
 * image alike. The tsconfig is developer-owned, so a template fix cannot reach
 * an MFE already generated; and a line matcher cannot express "has a BFF AND
 * this line", which is why this is a rule and not a PLATFORM_MIGRATIONS entry.
 */
import { validateMfeConsistency } from '../validate';
import type { DSLManifest } from '@seans-mfe/dsl';

const MFE = '/abs/mfe';

const manifest = (bff: boolean): DSLManifest =>
  ({
    name: 'meridian-operators',
    hosts: [{ id: 'meridian' }],
    version: '1.0.0',
    type: 'remote',
    language: 'typescript',
    framework: 'qwik',
    bundler: 'vite',
    capabilities: [{ OperatorDirectory: { type: 'domain', description: 'Operators' } }],
    ...(bff
      ? { data: { sources: [{ name: 'Harbormaster', handler: { openapi: { source: './specs/h.yaml' } } }], serve: { endpoint: '/graphql' } } }
      : {}),
  }) as unknown as DSLManifest;

const tsconfig = (module: string) => ({
  path: `${MFE}/tsconfig.json`,
  text: [
    '{',
    '  // Comments are legal in a tsconfig.',
    '  "compilerOptions": {',
    '    "target": "ES2022",',
    `    "module": "${module}",`,
    '    "moduleResolution": "Bundler"',
    '  },',
    '  "ts-node": { "compilerOptions": { "module": "commonjs" } }',
    '}',
  ].join('\n'),
});

const run = (bff: boolean, module: string) =>
  validateMfeConsistency({
    manifest: manifest(bff),
    framework: 'qwik',
    packageDependencies: {},
    sharedEntries: [],
    sources: [tsconfig(module)],
  }).issues.filter((i) => i.rule === 'bff-mesh-commonjs');

describe('bff-mesh-commonjs', () => {
  it.each(['ESNext', 'es2022', 'ES2020'])('flags a BFF MFE whose tsconfig module is %s, naming the line', (module) => {
    const [issue, ...rest] = run(true, module);
    expect(rest).toEqual([]);
    expect(issue.location).toBe(`${MFE}/tsconfig.json:5`);
    expect(issue.severity ?? 'error').toBe('error');
    expect(issue.message).toMatch(/mesh build/);
    expect(issue.fix).toMatch(/"module": "Preserve"/);
  });

  it.each(['Preserve', 'commonjs', 'NodeNext'])('is silent for module %s', (module) => {
    expect(run(true, module)).toEqual([]);
  });

  it('is silent for an MFE with no BFF, whatever its module', () => {
    expect(run(false, 'ESNext')).toEqual([]);
  });

  it('reads only the root tsconfig, not one under src/', () => {
    const issues = validateMfeConsistency({
      manifest: manifest(true),
      framework: 'qwik',
      packageDependencies: {},
      sharedEntries: [],
      sources: [{ ...tsconfig('ESNext'), path: `${MFE}/src/tsconfig.json` }],
    }).issues.filter((i) => i.rule === 'bff-mesh-commonjs');
    expect(issues).toEqual([]);
  });
});
