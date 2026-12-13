/**
 * mfe:validate command-core tests (#296).
 *
 * Exercises the I/O wrapper (`mfeValidateCommand`) end-to-end on a temp MFE
 * fixture: reads the manifest/package.json/rspack config, runs the pure rules,
 * and throws a typed BusinessError (non-zero exit) on any inconsistency.
 */

import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs-extra';
import { mfeValidateCommand } from '../validate';
import { DEPENDENCY_VERSIONS } from '@seans-mfe/codegen';
import { BusinessError } from '@seans-mfe/contracts';

const REACT = DEPENDENCY_VERSIONS.react.react;
const REACT_DOM = DEPENDENCY_VERSIONS.react.reactDom;
const RUNTIME = '@seans-mfe-tool/runtime';

interface Fixture {
  packageDeps?: Record<string, string>;
  sharedReactVersion?: string;
  /** Extra top-level manifest YAML lines, appended as-is. */
  manifestLines?: string[];
}

async function writeFixture(dir: string, fx: Fixture = {}): Promise<void> {
  await fs.ensureDir(dir);
  await fs.writeFile(
    path.join(dir, 'mfe-manifest.yaml'),
    [
      'name: fixture-mfe',
      'version: 1.0.0',
      'type: remote',
      'language: typescript',
      'framework: react',
      'bundler: rspack',
      'hosts:',
      '  - id: fixture',
      'capabilities:',
      '  - Demo:',
      '      type: domain',
      '      description: demo capability',
      'dependencies:',
      '  design-system:',
      "    styled-components: '^6.1.0'",
      ...(fx.manifestLines ?? []),
    ].join('\n'),
  );
  await fs.writeJson(path.join(dir, 'package.json'), {
    name: 'fixture-mfe',
    version: '1.0.0',
    dependencies: fx.packageDeps ?? {
      react: REACT,
      'react-dom': REACT_DOM,
      'styled-components': '^6.1.0',
      [RUNTIME]: DEPENDENCY_VERSIONS.runtime.package,
    },
  });
  const sharedReact = fx.sharedReactVersion ?? REACT;
  await fs.writeFile(
    path.join(dir, 'rspack.config.js'),
    `module.exports = {
      plugins: [
        new ModuleFederationPlugin({
          shared: {
            react: { singleton: true, requiredVersion: '${sharedReact}', eager: true },
            'react-dom': { singleton: true, requiredVersion: '${REACT_DOM}', eager: true }
          }
        })
      ]
    };`,
  );
}

describe('mfeValidateCommand', () => {
  let tmp: string;
  let logSpy: jest.SpyInstance;

  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'mfe-validate-'));
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    logSpy.mockRestore();
    await fs.remove(tmp);
  });

  it('passes a consistent MFE and returns a structured result', async () => {
    await writeFixture(tmp);
    const res = await mfeValidateCommand({ dir: tmp });
    expect(res.ok).toBe(true);
    expect(res.issues).toEqual([]);
    expect(res.checked).toContain('react-pinned');
    expect(res.mfe).toBe('fixture-mfe');
  });

  it('throws BusinessError when react is not pinned to the platform version', async () => {
    await writeFixture(tmp, {
      packageDeps: {
        react: '^19.0.0',
        'react-dom': REACT_DOM,
        [RUNTIME]: DEPENDENCY_VERSIONS.runtime.package,
      },
    });
    await expect(mfeValidateCommand({ dir: tmp })).rejects.toBeInstanceOf(BusinessError);
  });

  it('throws when a federation shared version diverges from the platform version', async () => {
    await writeFixture(tmp, { sharedReactVersion: '^18.2.0' });
    await expect(mfeValidateCommand({ dir: tmp })).rejects.toMatchObject({
      code: 'MFE_INCONSISTENT',
    });
  });

  describe('the rust/ source root (ADR-099)', () => {
    const rustWithBff = [
      'data:',
      '  sources:',
      '    - name: S',
      '      handler:',
      '        openapi:',
      '          source: ./s.yaml',
      'targets:',
      '  rust: {}',
    ];

    it('scans rust/ — a present query document satisfies rust-capability-query', async () => {
      await writeFixture(tmp, { manifestLines: rustWithBff });
      await fs.outputFile(path.join(tmp, 'rust/src/features/demo_query.rs'), 'pub const DOCUMENT: &str = "";');
      const res = await mfeValidateCommand({ dir: tmp });
      expect(res.checked).toContain('rust-capability-query');
      expect(res.ok).toBe(true);
    });

    it('does not count Cargo build output under rust/target/ as source', async () => {
      await writeFixture(tmp, { manifestLines: rustWithBff });
      await fs.outputFile(
        path.join(tmp, 'rust/target/debug/build/x/out/rust/src/features/demo_query.rs'),
        'pub const DOCUMENT: &str = "";',
      );
      await expect(mfeValidateCommand({ dir: tmp })).rejects.toMatchObject({ code: 'MFE_INCONSISTENT' });
    });
  });

  it('does not scan the browser build\'s generated output (ADR-100)', async () => {
    // wasm-bindgen writes rust/web/www/pkg/*.js, which throws raw Errors. It is
    // build output, not developer-owned source, so no migration rule may see it.
    await writeFixture(tmp, { manifestLines: ['targets:', '  rust:', '    wasm: true'] });
    await fs.outputFile(path.join(tmp, 'rust/web/src/features/demo.rs'), 'pub fn render() {}');
    await fs.outputFile(path.join(tmp, 'rust/web/www/pkg/mfe.js'), "throw new Error('boom');");
    await fs.outputFile(path.join(tmp, 'rust/web/target/x.rs'), '');
    const res = await mfeValidateCommand({ dir: tmp });
    expect(res.issues.filter((i) => i.rule === 'platform-migrations')).toEqual([]);
  });

  describe('the root Dockerfile (#346)', () => {
    const OLD_INSTALL = [
      'FROM node:20-slim AS builder',
      'COPY package.json ./',
      'RUN npm install --no-audit --no-fund',
    ].join('\n');

    it('is scanned, so a Dockerfile migration can fire and name its line', async () => {
      await writeFixture(tmp);
      await fs.writeFile(path.join(tmp, 'Dockerfile'), OLD_INSTALL);
      const res = await mfeValidateCommand({ dir: tmp });
      const hit = res.issues.find(
        (i) => i.rule === 'platform-migrations' && i.message.includes('lockfile'),
      );
      expect(hit?.location).toMatch(/Dockerfile:2$/);
    });

    it('is silent once the Dockerfile installs from the lockfile', async () => {
      await writeFixture(tmp);
      await fs.writeFile(
        path.join(tmp, 'Dockerfile'),
        ['COPY package*.json ./', 'RUN npm ci --no-audit --no-fund'].join('\n'),
      );
      const res = await mfeValidateCommand({ dir: tmp });
      expect(res.issues.filter((i) => i.rule === 'platform-migrations')).toEqual([]);
    });
  });

  it('scans the root tsconfig.json, so bff-mesh-commonjs can name its line (ADR-132)', async () => {
    await writeFixture(tmp, {
      manifestLines: ['data:', '  sources:', '    - name: Api', '      handler:', '        openapi:', '          source: ./specs/api.yaml'],
    });
    // Without the tsconfig the same MFE is consistent, so the rejection below is this rule's.
    await expect(mfeValidateCommand({ dir: tmp })).resolves.toBeDefined();
    await fs.writeFile(path.join(tmp, 'tsconfig.json'), '{\n  "compilerOptions": {\n    "module": "ESNext"\n  }\n}\n');
    await expect(mfeValidateCommand({ dir: tmp })).rejects.toMatchObject({ code: 'MFE_INCONSISTENT' });
  });

  it('throws a typed error when the directory has no manifest', async () => {
    await expect(mfeValidateCommand({ dir: tmp })).rejects.toBeDefined();
  });
});
