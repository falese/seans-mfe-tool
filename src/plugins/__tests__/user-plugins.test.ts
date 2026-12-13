/**
 * The in-house user-plugin store (ADR-131).
 *
 * It replaces @oclif/plugin-plugins, so the contract it must keep is the one
 * oclif core reads at startup: `<dataDir>/package.json`, with `oclif.plugins`
 * entries of `{ type: 'user', name, tag }` (installed under
 * `<dataDir>/node_modules`) or `{ type: 'link', name, root }`. Every test
 * below runs against a real temporary data dir and a fake npm, so nothing
 * touches the registry.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BusinessError, SystemError, ValidationError } from '@seans-mfe/contracts';
import {
  installPlugin,
  linkPlugin,
  listPlugins,
  parsePluginSpec,
  readStore,
  uninstallPlugin,
  unfriendlyName,
  type NpmRunner,
  type StoreOptions,
} from '../user-plugins';

const tmp = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'smt-plugins-'));

function writePackage(dir: string, pkg: Record<string, unknown>): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg));
}

/**
 * A fake npm that does to `<cwd>/node_modules` what `npm install` would, for
 * the packages a test says exist, and records every call.
 */
function fakeNpm(packages: Record<string, Record<string, unknown>>): NpmRunner & { calls: string[][] } {
  const calls: string[][] = [];
  const run = async (args: string[], cwd: string): Promise<void> => {
    calls.push(args);
    const [verb, ...rest] = args;
    const specs = rest.filter((a) => !a.startsWith('-'));
    const pkgPath = path.join(cwd, 'package.json');
    const pjson = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { dependencies?: Record<string, string> };
    pjson.dependencies ??= {};
    for (const spec of specs) {
      const at = spec.lastIndexOf('@');
      const name = at > 0 ? spec.slice(0, at) : spec;
      if (verb === 'install') {
        const pkg = packages[name];
        if (!pkg) throw new Error(`npm ERR! 404 ${name}`);
        writePackage(path.join(cwd, 'node_modules', name), { name, ...pkg });
        pjson.dependencies[name] = `^${String(pkg.version ?? '1.0.0')}`;
      } else if (verb === 'uninstall') {
        fs.rmSync(path.join(cwd, 'node_modules', name), { recursive: true, force: true });
        delete pjson.dependencies[name];
      }
    }
    fs.writeFileSync(pkgPath, JSON.stringify(pjson));
  };
  return Object.assign(run, { calls });
}

const PLUGIN = { version: '1.2.0', oclif: { commands: './dist/commands' } };

function options(dataDir: string, npm: NpmRunner, extra: Partial<StoreOptions> = {}): StoreOptions {
  return {
    dataDir,
    cliName: 'seans-mfe-tool',
    scope: '@seans-mfe',
    corePlugins: ['@oclif/plugin-help', '@seans-mfe/plugin-bff'],
    npm,
    packageExists: async (name) => name === '@seans-mfe/plugin-hello',
    ...extra,
  };
}

describe('parsePluginSpec', () => {
  it.each([
    ['@falese/coder-plugin', '@falese/coder-plugin', 'latest'],
    ['@falese/coder-plugin@2.1.0', '@falese/coder-plugin', '2.1.0'],
    ['hello', 'hello', 'latest'],
    ['hello@beta', 'hello', 'beta'],
  ])('%s → %s @ %s', (input, name, tag) => {
    expect(parsePluginSpec(input)).toEqual({ name, tag });
  });

  it.each(['../my-plugin', '/abs/path', 'git+https://github.com/x/y', 'file:./x', 'UPPER', 'a b', '@scope', ''])(
    'refuses %p, which is not a registry package name',
    (input) => {
      expect(() => parsePluginSpec(input)).toThrow(ValidationError);
    },
  );

  it('points a path at plugins:link', () => {
    expect(() => parsePluginSpec('./my-plugin')).toThrow(/plugins:link/);
  });
});

describe('unfriendlyName', () => {
  it('expands a bare name into the CLI scope, as plugin-plugins did', () => {
    expect(unfriendlyName('hello', '@seans-mfe')).toBe('@seans-mfe/plugin-hello');
  });
  it('leaves a scoped name alone', () => {
    expect(unfriendlyName('@falese/x', '@seans-mfe')).toBeUndefined();
  });
});

describe('readStore', () => {
  it('starts empty when the data dir has no package.json', async () => {
    const store = await readStore(tmp());
    expect(store.oclif.plugins).toEqual([]);
    expect(store.dependencies).toEqual({});
  });

  it('reads the file @oclif/plugin-plugins wrote, string entries included', async () => {
    const dataDir = tmp();
    writePackage(dataDir, {
      name: 'seans-mfe-tool',
      private: true,
      dependencies: { '@falese/a': '^1.0.0' },
      oclif: { schema: 1, plugins: ['@falese/a', { name: '@falese/b', type: 'link', root: '/src/b' }] },
    });
    const store = await readStore(dataDir);
    expect(store.oclif.plugins).toEqual([
      { name: '@falese/a', tag: 'latest', type: 'user' },
      { name: '@falese/b', type: 'link', root: '/src/b' },
    ]);
  });
});

describe('installPlugin', () => {
  it('installs into the data dir with npm and records a user plugin oclif core will load', async () => {
    const dataDir = tmp();
    const npm = fakeNpm({ '@falese/coder-plugin': PLUGIN });
    const installed = await installPlugin('@falese/coder-plugin', options(dataDir, npm));

    expect(installed).toEqual({ name: '@falese/coder-plugin', tag: 'latest', type: 'user', version: '1.2.0' });
    expect(npm.calls[0]).toEqual(expect.arrayContaining(['install', '@falese/coder-plugin@latest']));
    expect(npm.calls[0]).toEqual(expect.arrayContaining(['--omit=dev']));

    const pjson = JSON.parse(fs.readFileSync(path.join(dataDir, 'package.json'), 'utf8'));
    expect(pjson.name).toBe('seans-mfe-tool');
    expect(pjson.private).toBe(true);
    expect(pjson.oclif).toEqual({ schema: 1, plugins: [{ name: '@falese/coder-plugin', tag: 'latest', type: 'user' }] });
    expect(pjson.dependencies['@falese/coder-plugin']).toBeDefined();
  });

  it('resolves a bare name to the CLI scope when that package exists', async () => {
    const dataDir = tmp();
    const npm = fakeNpm({ '@seans-mfe/plugin-hello': PLUGIN });
    const installed = await installPlugin('hello', options(dataDir, npm));
    expect(installed.name).toBe('@seans-mfe/plugin-hello');
  });

  it('keeps the tag a user asked for', async () => {
    const dataDir = tmp();
    const npm = fakeNpm({ '@falese/x': PLUGIN });
    const installed = await installPlugin('@falese/x@2.0.0', options(dataDir, npm));
    expect(installed.tag).toBe('2.0.0');
    expect(npm.calls[0]).toContain('@falese/x@2.0.0');
  });

  it('replaces an earlier entry for the same plugin rather than duplicating it', async () => {
    const dataDir = tmp();
    const npm = fakeNpm({ '@falese/x': PLUGIN });
    await installPlugin('@falese/x', options(dataDir, npm));
    await installPlugin('@falese/x@beta', options(dataDir, npm));
    expect((await readStore(dataDir)).oclif.plugins).toEqual([{ name: '@falese/x', tag: 'beta', type: 'user' }]);
  });

  it('rolls back a package that is not an oclif plugin', async () => {
    const dataDir = tmp();
    const npm = fakeNpm({ 'left-pad': { version: '1.3.0' } });
    await expect(installPlugin('left-pad', options(dataDir, npm))).rejects.toThrow(ValidationError);
    expect(npm.calls.at(-1)?.[0]).toBe('uninstall');
    expect((await readStore(dataDir)).oclif.plugins).toEqual([]);
    expect(fs.existsSync(path.join(dataDir, 'node_modules', 'left-pad'))).toBe(false);
  });

  it('refuses a plugin the CLI already ships', async () => {
    const npm = fakeNpm({});
    await expect(installPlugin('@seans-mfe/plugin-bff', options(tmp(), npm))).rejects.toThrow(BusinessError);
    expect(npm.calls).toEqual([]);
  });

  it('reports an npm failure as a SystemError and records nothing', async () => {
    const dataDir = tmp();
    await expect(installPlugin('@falese/missing', options(dataDir, fakeNpm({})))).rejects.toThrow(SystemError);
    expect((await readStore(dataDir)).oclif.plugins).toEqual([]);
  });
});

describe('linkPlugin', () => {
  it('records a link entry pointing at the plugin directory, with no npm call', async () => {
    const dataDir = tmp();
    const dir = tmp();
    writePackage(dir, { name: '@falese/plugin-skeleton', version: '0.1.0', oclif: { commands: './dist/commands' } });
    const npm = fakeNpm({});
    const linked = await linkPlugin(dir, options(dataDir, npm));
    expect(linked).toEqual({ name: '@falese/plugin-skeleton', type: 'link', root: dir, version: '0.1.0' });
    expect((await readStore(dataDir)).oclif.plugins).toEqual([{ name: '@falese/plugin-skeleton', type: 'link', root: dir }]);
    expect(npm.calls).toEqual([]);
  });

  it('refuses a directory that is not an oclif plugin', async () => {
    const dir = tmp();
    writePackage(dir, { name: 'not-a-plugin' });
    await expect(linkPlugin(dir, options(tmp(), fakeNpm({})))).rejects.toThrow(ValidationError);
  });

  it('refuses a directory with no package.json', async () => {
    await expect(linkPlugin(tmp(), options(tmp(), fakeNpm({})))).rejects.toThrow(ValidationError);
  });
});

describe('uninstallPlugin', () => {
  it('removes an installed plugin with npm and drops its entry', async () => {
    const dataDir = tmp();
    const npm = fakeNpm({ '@falese/x': PLUGIN });
    await installPlugin('@falese/x', options(dataDir, npm));
    const removed = await uninstallPlugin('@falese/x', options(dataDir, npm));
    expect(removed).toEqual({ name: '@falese/x', type: 'user' });
    expect(npm.calls.at(-1)).toEqual(expect.arrayContaining(['uninstall', '@falese/x']));
    expect((await readStore(dataDir)).oclif.plugins).toEqual([]);
  });

  it('unlinks a linked plugin by name or by its directory, without npm', async () => {
    const dataDir = tmp();
    const dir = tmp();
    writePackage(dir, { name: '@falese/linked', oclif: {} });
    const npm = fakeNpm({});
    await linkPlugin(dir, options(dataDir, npm));
    await uninstallPlugin(dir, options(dataDir, npm));
    expect((await readStore(dataDir)).oclif.plugins).toEqual([]);
    expect(npm.calls).toEqual([]);
  });

  it('accepts the bare name a plugin was installed by', async () => {
    const dataDir = tmp();
    const npm = fakeNpm({ '@seans-mfe/plugin-hello': PLUGIN });
    await installPlugin('hello', options(dataDir, npm));
    await uninstallPlugin('hello', options(dataDir, npm));
    expect((await readStore(dataDir)).oclif.plugins).toEqual([]);
  });

  it('says so when nothing by that name is installed', async () => {
    await expect(uninstallPlugin('@falese/nope', options(tmp(), fakeNpm({})))).rejects.toThrow(BusinessError);
  });
});

describe('listPlugins', () => {
  it('lists installed and linked plugins with their versions', async () => {
    const dataDir = tmp();
    const dir = tmp();
    writePackage(dir, { name: '@falese/linked', version: '0.3.0', oclif: {} });
    const npm = fakeNpm({ '@falese/x': PLUGIN });
    await installPlugin('@falese/x', options(dataDir, npm));
    await linkPlugin(dir, options(dataDir, npm));
    expect(await listPlugins(options(dataDir, npm))).toEqual([
      { name: '@falese/linked', type: 'link', version: '0.3.0', root: dir },
      { name: '@falese/x', type: 'user', version: '1.2.0', tag: 'latest', root: path.join(dataDir, 'node_modules', '@falese/x') },
    ]);
  });
});
