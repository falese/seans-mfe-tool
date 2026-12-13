/**
 * The Solid + rspack variant (ADR-130).
 *
 * What a generated Solid MFE must be, asserted from the generator's output:
 * Solid's own toolchain (babel-preset-solid, not SWC's React transform), the
 * Solid runtime class, solid-js shared as a singleton with its subpaths, and
 * — the regression this lane is most exposed to — no React anywhere. The React
 * lane is the default fallback for everything, so a Solid manifest that quietly
 * produces a React MFE is the failure to pin.
 */

import { generateAllFiles, DEPENDENCY_VERSIONS } from '../unified-generator';
import { parseFederationSharedEntries, validateMfeConsistency } from '../validate';
import type { DSLManifest } from '@seans-mfe/dsl';
import * as fs from 'fs-extra';
import path from 'path';

import '../../../plugin-bff/src/codegen';

const manifest: DSLManifest = {
  name: 'solid-demo',
  version: '1.0.0',
  type: 'remote',
  language: 'typescript',
  framework: 'solid',
  bundler: 'rspack',
  description: 'Solid test manifest',
  endpoint: 'http://localhost:3201',
  hosts: [{ id: 'demo' }],
  capabilities: [
    { Counter: { type: 'domain', description: 'Counts things' } },
    { Health: { type: 'platform', description: 'Health check' } },
  ],
} as DSLManifest;

const basePath = path.join(__dirname, 'output-solid');

async function gen(m: DSLManifest = manifest) {
  const { files } = await generateAllFiles(m, basePath);
  const get = (rel: string) => files.find((f) => f.path === path.join(basePath, rel));
  return { files, get };
}

describe('unified-generator solid-rspack variant (ADR-130)', () => {
  afterAll(async () => {
    await fs.remove(basePath);
  });

  it('selects the Solid variant from `framework: solid` with no plugin loaded (ADR-061)', async () => {
    const { get } = await gen();
    expect(get('src/platform/base-mfe/mfe.ts')!.content).toContain(
      "import { SolidRemoteMFE, type SolidBindings } from '@seans-mfe-tool/runtime/solid';",
    );
  });

  it('injects the MFE’s own solid-js into the runtime — one reactive runtime per MFE', async () => {
    const mfe = (await gen()).get('src/platform/base-mfe/mfe.ts')!.content;
    expect(mfe).toContain("import { createComponent, ErrorBoundary } from 'solid-js';");
    expect(mfe).toContain("import { render } from 'solid-js/web';");
    expect(mfe).toContain("import { createStore, reconcile } from 'solid-js/store';");
    expect(mfe).toContain(
      'protected readonly solid: SolidBindings = { createComponent, ErrorBoundary, render, createStore, reconcile };',
    );
  });

  it('emits the Solid file set', async () => {
    const { get } = await gen();
    for (const f of [
      'package.json',
      'rspack.config.js',
      'tsconfig.json',
      'src/index.tsx',
      'src/App.tsx',
      'src/remote.tsx',
      'src/features/Counter/Counter.tsx',
      'src/features/Counter/Counter.test.tsx',
      'src/features/Counter/index.ts',
      'src/platform/base-mfe/mfe.ts',
      'src/platform/base-mfe/bootstrap.ts',
      'src/platform/base-mfe/mfe.test.ts',
      'src/platform/base-mfe/types.ts',
      'public/index.html',
      '.gitignore',
    ]) {
      expect(get(f)).toBeDefined();
    }
  });

  it('imports no React and no MUI anywhere', async () => {
    const { files } = await gen();
    const offenders = files
      .filter((f) => /\.(tsx?|js|json)$/.test(f.path))
      .filter((f) => /['"](react|react-dom[^'"]*|@mui\/[^'"]+|@emotion\/[^'"]+)['"]/.test(f.content))
      .map((f) => path.relative(basePath, f.path));
    expect(offenders).toEqual([]);
  });

  it('declares solid-js at the platform version, and the Solid toolchain', async () => {
    const { get } = await gen();
    const pkg = JSON.parse(get('package.json')!.content);
    expect(pkg.dependencies['solid-js']).toBe(DEPENDENCY_VERSIONS.solid.solidJs);
    expect(pkg.devDependencies['babel-preset-solid']).toBe(DEPENDENCY_VERSIONS.solid.babelPresetSolid);
    expect(pkg.devDependencies['@solidjs/testing-library']).toBe(DEPENDENCY_VERSIONS.solid.testingLibrary);
    expect(pkg.devDependencies['@seans-mfe-tool/runtime']).toBe(DEPENDENCY_VERSIONS.runtime.package);
    // Jest compiles JSX with Solid's preset, and resolves solid-js to its
    // browser build — under the default `node` condition it gets the SSR one.
    expect(JSON.stringify(pkg.jest.transform)).toContain('babel-preset-solid');
    expect(pkg.jest.testEnvironmentOptions.customExportConditions).toContain('browser');
  });

  it('shares solid-js and both subpaths as singletons at the platform version', async () => {
    const { get } = await gen();
    const cfg = get('rspack.config.js')!.content;
    const shared = parseFederationSharedEntries(cfg);
    expect(shared.map((s) => s.name).sort()).toEqual(['solid-js', 'solid-js/store', 'solid-js/web']);
    for (const s of shared) expect(s.requiredVersion).toBe(DEPENDENCY_VERSIONS.solid.solidJs);
    // A subpath's own package.json carries no version, so federation cannot
    // version-match it and rspack warns; the share states its package's.
    expect(cfg).toContain("'solid-js/web': {\n          singleton: true,\n          requiredVersion: '" +
      DEPENDENCY_VERSIONS.solid.solidJs + "',\n          version: require('solid-js/package.json').version,");
    expect(cfg.match(/version: require\('solid-js\/package.json'\)\.version/g)).toHaveLength(2);
    expect(cfg).toContain('babel-preset-solid');
    expect(cfg).toContain("'./App': './src/remote.tsx'");
  });

  it('owns its root tsconfig — Solid JSX needs jsxImportSource, with or without a BFF', async () => {
    const withData = {
      ...manifest,
      data: {
        sources: [{ name: 'TestAPI', handler: { openapi: { source: './test.yaml' } } }],
        serve: { endpoint: '/graphql', playground: true },
      },
    } as DSLManifest;
    for (const m of [manifest, withData]) {
      const { get } = await gen(m);
      const tsconfig = get('tsconfig.json')!.content;
      expect(tsconfig).toContain('"jsxImportSource": "solid-js"');
      expect(tsconfig).toContain('"jsx": "preserve"');
    }
  });

  it('tags the presentation handle as solid', async () => {
    const { get } = await gen();
    expect(get('src/remote.tsx')!.content).toContain("framework: 'solid'");
  });

  it('writes a feature component Solid can compile, and resolves it by name in mfe.ts', async () => {
    const { get } = await gen();
    const component = get('src/features/Counter/Counter.tsx')!.content;
    expect(component).toContain("from 'solid-js'");
    expect(component).toMatch(/export const Counter: Component<CounterProps>/);
    expect(get('src/platform/base-mfe/mfe.ts')!.content).toContain("case 'Counter':");
  });

  it('passes the consistency rules check:mfe-consistency applies', async () => {
    const { get } = await gen();
    const pkg = JSON.parse(get('package.json')!.content);
    const result = validateMfeConsistency({
      manifest,
      framework: 'solid',
      packageDependencies: { ...pkg.dependencies, ...pkg.devDependencies },
      sharedEntries: parseFederationSharedEntries(get('rspack.config.js')!.content),
    });
    expect(result.issues).toEqual([]);
  });

  it('keeps a declared design system verbatim instead of seeding MUI', async () => {
    const withDs = {
      ...manifest,
      dependencies: { 'design-system': { '@kobalte/core': '^0.13.0' }, runtime: { 'solid-js': '^1.0.0' } },
    } as DSLManifest;
    const { get } = await gen(withDs);
    const pkg = JSON.parse(get('package.json')!.content);
    expect(pkg.dependencies['@kobalte/core']).toBe('^0.13.0');
    // The framework pin is the platform's, not the manifest's (ADR-050, #293).
    expect(pkg.dependencies['solid-js']).toBe(DEPENDENCY_VERSIONS.solid.solidJs);
  });

  it('emits a Solid DeclaredSlot when the manifest provides slots (ADR-067)', async () => {
    const withSlots = { ...manifest, providesSlots: [{ id: 'sidebar' }] } as DSLManifest;
    const { get } = await gen(withSlots);
    const slots = get('src/slots.tsx')!.content;
    expect(slots).toContain('export function DeclaredSlot');
    expect(slots).toContain("from 'solid-js'");
    expect(slots).toContain("export type DeclaredSlotId = 'sidebar'");
  });
});
