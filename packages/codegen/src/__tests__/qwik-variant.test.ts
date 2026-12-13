/**
 * The Qwik + Vite variant (ADR-132).
 *
 * What a generated Qwik MFE must be, asserted from the generator's output:
 * built by Vite with the Qwik optimizer, a generated federation container
 * instead of a bundler-emitted one, the runtime handed the MFE's own compiled
 * host, tests written for Vitest — and, the regression any non-default lane is
 * most exposed to, no React and no rspack anywhere.
 */

import { generateAllFiles, DEPENDENCY_VERSIONS, resolveWebTarget } from '../unified-generator';
import { parseFederationSharedEntries, validateMfeConsistency } from '../validate';
import type { DSLManifest } from '@seans-mfe/dsl';
import * as fs from 'fs-extra';
import path from 'path';

import '../../../plugin-bff/src/codegen';

const manifest: DSLManifest = {
  name: 'qwik-demo',
  version: '1.0.0',
  type: 'remote',
  language: 'typescript',
  framework: 'qwik',
  bundler: 'vite',
  description: 'Qwik test manifest',
  endpoint: 'http://localhost:3301',
  hosts: [{ id: 'demo' }],
  capabilities: [
    { Counter: { type: 'domain', description: 'Counts things' } },
    { Health: { type: 'platform', description: 'Health check' } },
  ],
} as DSLManifest;

const withData = {
  ...manifest,
  data: {
    sources: [{ name: 'TestAPI', handler: { openapi: { source: './test.yaml' } } }],
    serve: { endpoint: '/graphql', playground: true },
  },
} as DSLManifest;

const basePath = path.join(__dirname, 'output-qwik');

async function gen(m: DSLManifest = manifest) {
  const { files, diagnostics } = await generateAllFiles(m, basePath);
  const get = (rel: string) => files.find((f) => f.path === path.join(basePath, rel));
  return { files, get, diagnostics };
}

describe('unified-generator qwik-vite variant (ADR-132)', () => {
  afterAll(async () => {
    await fs.remove(basePath);
  });

  it('defaults the bundler to vite for `framework: qwik`', () => {
    const { bundler: _omitted, ...noBundler } = manifest;
    expect(resolveWebTarget(noBundler as DSLManifest)).toEqual({ framework: 'qwik', bundler: 'vite' });
  });

  it('selects the Qwik variant with no plugin loaded, and reports nothing wrong', async () => {
    const { get, diagnostics } = await gen();
    expect(get('src/platform/base-mfe/mfe.ts')!.content).toContain(
      "import { QwikRemoteMFE, type QwikBindings } from '@seans-mfe-tool/runtime/qwik';",
    );
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('hands the runtime this MFE’s own compiled Qwik host', async () => {
    const { get } = await gen();
    const mfe = get('src/platform/base-mfe/mfe.ts')!.content;
    expect(mfe).toContain("import { mountQwik } from './qwik-host';");
    expect(mfe).toContain('protected readonly qwik: QwikBindings = { mount: mountQwik };');
    const host = get('src/platform/base-mfe/qwik-host.tsx')!;
    expect(host.overwrite).toBe(true);
    expect(host.content).toContain('export async function mountQwik(');
    expect(host.content).toContain('useErrorBoundary');
  });

  it('emits the Qwik file set, with the dev page at the root and no public/index.html', async () => {
    const { get } = await gen();
    for (const f of [
      'package.json',
      'vite.config.mts',
      'tsconfig.json',
      'index.html',
      'public/remoteEntry.js',
      'src/index.tsx',
      'src/App.tsx',
      'src/remote.tsx',
      'src/features/Counter/Counter.tsx',
      'src/features/Counter/Counter.test.tsx',
      'src/features/Counter/index.ts',
      'src/platform/base-mfe/mfe.ts',
      'src/platform/base-mfe/mfe.test.ts',
      'src/platform/base-mfe/qwik-host.test.tsx',
      '.gitignore',
    ]) {
      expect(get(f)).toBeDefined();
    }
    // Vite copies public/ into dist verbatim: a public/index.html would
    // overwrite the page Vite builds from the root one.
    expect(get('public/index.html')).toBeUndefined();
    expect(get('rspack.config.js')).toBeUndefined();
  });

  it('imports no React, no MUI and no rspack anywhere', async () => {
    const { files } = await gen();
    const offenders = files
      .filter((f) => /\.(tsx?|js|json)$/.test(f.path))
      .filter((f) => /['"](react|react-dom[^'"]*|@mui\/[^'"]+|@emotion\/[^'"]+|@rspack\/[^'"]+)['"]/.test(f.content))
      .map((f) => path.relative(basePath, f.path));
    expect(offenders).toEqual([]);
  });

  it('declares Qwik at the platform version, with Vite and Vitest', async () => {
    const { get } = await gen();
    const pkg = JSON.parse(get('package.json')!.content);
    expect(pkg.dependencies['@builder.io/qwik']).toBe(DEPENDENCY_VERSIONS.qwik.qwik);
    expect(pkg.devDependencies.vite).toBe(DEPENDENCY_VERSIONS.qwik.vite);
    expect(pkg.devDependencies.vitest).toBe(DEPENDENCY_VERSIONS.qwik.vitest);
    // The floor for the tsconfig's "module": "Preserve".
    expect(pkg.devDependencies.typescript).toBe('^5.4.0');
    expect(pkg.devDependencies['@seans-mfe-tool/runtime']).toBe(DEPENDENCY_VERSIONS.runtime.package);
    expect(pkg.scripts.test).toBe('vitest run');
    expect(pkg.scripts.build).toContain('vite build');
    const withBff = JSON.parse((await gen(withData)).get('package.json')!.content);
    expect(withBff.scripts['test:contract']).toBe('mesh build && SMT_CONTRACT=1 vitest run');
    expect(pkg.jest).toBeUndefined();
  });

  it('builds remote.js under a fixed name with the optimizer, and serves it under that name in dev', async () => {
    const cfg = (await gen()).get('vite.config.mts')!.content;
    expect(cfg).toContain("qwikVite({ csr: true })");
    expect(cfg).toContain("input: { index: 'index.html', remote: 'src/remote.tsx' }");
    expect(cfg).toContain("chunk.name === 'remote' ? 'remote.js'");
    expect(cfg).toContain("preserveEntrySignatures: 'exports-only'");
    expect(cfg).toContain("if (req.url === '/remote.js') req.url = '/src/remote.tsx';");
    expect(cfg).toContain('port: 3301');
  });

  it('generates a container under the federation scope the control plane derives, sharing nothing', async () => {
    const entry = (await gen()).get('public/remoteEntry.js')!;
    expect(entry.overwrite).toBe(true);
    // compileControlPlane: scope = manifest.name with `-` → `_`.
    expect(entry.content).toContain("globalThis['qwik_demo'] = {");
    expect(entry.content).toContain("import(base + 'remote.js')");
    expect(entry.content).toContain("if (module === './App')");
    expect(parseFederationSharedEntries((await gen()).get('vite.config.mts')!.content)).toEqual([]);
  });

  it('owns its root tsconfig — Qwik JSX, with or without a BFF', async () => {
    for (const m of [manifest, withData]) {
      const tsconfig = JSON.parse((await gen(m)).get('tsconfig.json')!.content);
      expect(tsconfig.compilerOptions.jsxImportSource).toBe('@builder.io/qwik');
      expect(tsconfig.compilerOptions.types).toContain('vitest/globals');
      // ts-node runs the BFF server as CommonJS whatever the app's resolution.
      expect(tsconfig['ts-node'].compilerOptions.module).toBe('commonjs');
      // `mesh build` reads tsconfig.json: a `module` starting "es" makes it emit
      // ESM artifacts (top-level await) that the CommonJS server cannot require.
      expect(tsconfig.compilerOptions.module.toLowerCase().startsWith('es')).toBe(false);
      expect(tsconfig.compilerOptions.module).toBe('Preserve');
    }
  });

  it('writes the BFF connector test for Vitest, not Jest', async () => {
    const test = (await gen(withData)).get('src/platform/bff/bff.test.ts')!.content;
    expect(test.startsWith("import { vi, type Mock } from 'vitest';\n")).toBe(true);
    expect(test).toContain('global.fetch = vi.fn();');
    expect(test).toContain('(global.fetch as Mock)');
    expect(test).not.toMatch(/\bjest\b/);
  });

  it('writes Vitest tests everywhere else too', async () => {
    const { get } = await gen();
    const conformance = get('src/platform/base-mfe/mfe.test.ts')!.content;
    expect(conformance).toContain("import { vi, type MockInstance } from 'vitest';");
    expect(conformance).not.toMatch(/\bjest\b/);
    expect(get('src/features/Counter/Counter.test.tsx')!.content).toContain("from '@builder.io/qwik/testing'");
  });

  it('unmounts every capability the conformance test rendered before it empties the page', async () => {
    // Emptying the page under a live Qwik mount leaves a resource that settles
    // later re-rendering a detached tree; a shell unmounts first, so must the test.
    const conformance = (await gen()).get('src/platform/base-mfe/mfe.test.ts')!.content;
    const after = conformance.slice(conformance.indexOf('afterEach('));
    expect(after.indexOf('mfe.unmount(id)')).toBeGreaterThan(-1);
    expect(after.indexOf('mfe.unmount(id)')).toBeLessThan(after.indexOf("document.body.innerHTML = ''"));
  });

  it('runs the BFF contract tests against one graphql — the CommonJS entry Mesh requires', async () => {
    const config = (await gen(withData)).get('vite.config.mts')!.content;
    expect(config).toContain("alias: [{ find: /^graphql$/, replacement: 'graphql/index.js' }]");
    // No BFF, no graphql to pin.
    expect((await gen()).get('vite.config.mts')!.content).not.toContain('graphql');
  });

  it('names Vite, not rspack, as the dev server in the BFF\'s startup note', async () => {
    const server = (await gen(withData)).get('server.ts')!.content;
    expect(server).toContain('MFE assets served by vite dev server on port');
    expect(server).not.toContain('rspack');
  });

  it('tags the presentation handle as qwik', async () => {
    expect((await gen()).get('src/remote.tsx')!.content).toContain("framework: 'qwik'");
  });

  it('writes a component$ per capability, and resolves it by name in mfe.ts', async () => {
    const { get } = await gen();
    const component = get('src/features/Counter/Counter.tsx')!.content;
    expect(component).toContain("import { component$ } from '@builder.io/qwik';");
    expect(component).toContain('export const Counter = component$<CounterProps>(');
    expect(get('src/platform/base-mfe/mfe.ts')!.content).toContain("case 'Counter':");
  });

  it('passes the consistency rules check:mfe-consistency applies', async () => {
    const { get } = await gen();
    const pkg = JSON.parse(get('package.json')!.content);
    const result = validateMfeConsistency({
      manifest,
      framework: 'qwik',
      packageDependencies: { ...pkg.dependencies, ...pkg.devDependencies },
      sharedEntries: [],
    });
    expect(result.issues).toEqual([]);
  });

  it('emits a Qwik DeclaredSlot when the manifest provides slots (ADR-067)', async () => {
    const slots = (await gen({ ...manifest, providesSlots: [{ id: 'sidebar' }] } as DSLManifest)).get(
      'src/slots.tsx',
    )!.content;
    expect(slots).toContain('export const DeclaredSlot = component$(');
    expect(slots).toContain("from '@builder.io/qwik'");
    expect(slots).toContain("export type DeclaredSlotId = 'sidebar'");
  });
});
