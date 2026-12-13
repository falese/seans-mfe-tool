/**
 * User plugins: install, link, uninstall and list the oclif plugins a person
 * adds to seans-mfe-tool after installing it (ADR-131).
 *
 * This replaces @oclif/plugin-plugins. That package ships a full copy of npm
 * inside itself, and with it every advisory against npm's own dependencies —
 * no release of npm could clear them, so the CLI's production audit could not
 * be clean while it was installed. What the feature actually needs is small:
 * run the user's own npm in the CLI's data directory, and keep one file that
 * oclif core already reads at startup.
 *
 * That file is the whole contract, and it is unchanged, so plugins installed
 * by @oclif/plugin-plugins keep loading:
 *
 *   <dataDir>/package.json
 *     dependencies   what npm installed under <dataDir>/node_modules
 *     oclif.plugins  [{ type: 'user', name, tag }]   installed from the registry
 *                    [{ type: 'link', name, root }]  a local directory, live
 *
 * oclif core's PluginLoader.loadUserPlugins reads `oclif.plugins` from it and
 * loads each entry; nothing here has to be registered with oclif.
 */

import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import { BusinessError, SystemError, ValidationError } from '@seans-mfe/contracts';

export interface UserPluginEntry {
  name: string;
  type: 'user';
  tag: string;
}

export interface LinkPluginEntry {
  name: string;
  type: 'link';
  root: string;
}

export type PluginEntry = UserPluginEntry | LinkPluginEntry;

export interface PluginStore {
  [key: string]: unknown;
  dependencies: Record<string, string>;
  oclif: { schema: 1; plugins: PluginEntry[] };
}

/** Runs npm with `args` in `cwd`; rejects when npm exits non-zero. */
export type NpmRunner = (args: string[], cwd: string) => Promise<void>;

export interface StoreOptions {
  /** The CLI's oclif data directory (`this.config.dataDir`). */
  dataDir: string;
  /** Written as the store's `name`, as plugin-plugins did. */
  cliName: string;
  /** The CLI's npm scope: a bare `hello` may mean `@seans-mfe/plugin-hello`. */
  scope?: string;
  /** Plugins the CLI already ships; installing one again is refused. */
  corePlugins?: string[];
  npm?: NpmRunner;
  /** Whether the registry has a package by this name. */
  packageExists?: (name: string) => Promise<boolean>;
}

export interface ListedPlugin {
  name: string;
  type: 'user' | 'link';
  version?: string;
  tag?: string;
  root: string;
}

export interface InstalledPlugin {
  name: string;
  type: 'user';
  tag: string;
  version?: string;
}

export interface LinkedPlugin {
  name: string;
  type: 'link';
  root: string;
  version?: string;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** npm's package-name rule: lowercase, URL-safe, optionally scoped. */
const PACKAGE_NAME = /^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;
/** A dist-tag, version or range — nothing a shell or npm would read as another argument. */
const TAG = /^[A-Za-z0-9.*^~<>=+_-]+$/;

/**
 * `name` or `name@tag`, scoped or not. Paths, URLs and git specs are refused:
 * a local directory is what `plugins:link` is for, and a URL install would
 * have to guess which package it produced.
 */
export function parsePluginSpec(input: string): { name: string; tag: string } {
  const spec = input.trim();
  if (/^[./\\~]/.test(spec) || spec.includes(':') || spec.includes('\\')) {
    throw new ValidationError(
      `"${input}" is a path or URL, not a registry package. To use a local plugin, run: seans-mfe-tool plugins:link ${input}`,
      'plugin',
      'registry-package-name',
    );
  }
  const at = spec.lastIndexOf('@');
  const [name, tag] = at > 0 ? [spec.slice(0, at), spec.slice(at + 1)] : [spec, 'latest'];
  if (!PACKAGE_NAME.test(name) || !TAG.test(tag)) {
    throw new ValidationError(
      `"${input}" is not an npm package name (optionally @version or @tag)`,
      'plugin',
      'registry-package-name',
    );
  }
  return { name, tag };
}

/** `hello` → `@seans-mfe/plugin-hello`, the convention plugin-plugins applied. Scoped names stay as given. */
export function unfriendlyName(name: string, scope: string | undefined): string | undefined {
  if (!scope || name.includes('@') || name.includes('/')) return undefined;
  return `${scope}/plugin-${name}`;
}

// ---------------------------------------------------------------------------
// The store
// ---------------------------------------------------------------------------

const storePath = (dataDir: string): string => path.join(dataDir, 'package.json');

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One entry as plugin-plugins wrote it: a bare string meant a user plugin at `latest`. */
function normalizeEntry(raw: unknown): PluginEntry | undefined {
  if (typeof raw === 'string') return { name: raw, tag: 'latest', type: 'user' };
  if (!isRecord(raw) || typeof raw.name !== 'string') return undefined;
  if (raw.type === 'link' && typeof raw.root === 'string') return { name: raw.name, type: 'link', root: raw.root };
  return { name: raw.name, tag: typeof raw.tag === 'string' ? raw.tag : 'latest', type: 'user' };
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await fs.readFile(file, 'utf8')) as unknown;
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

/** The data dir's package.json, or an empty store when there is none yet. */
export async function readStore(dataDir: string): Promise<PluginStore> {
  const file = storePath(dataDir);
  const raw: unknown = (await exists(file)) ? await readJson(file) : {};
  const pjson = isRecord(raw) ? raw : {};
  const oclif = isRecord(pjson.oclif) ? pjson.oclif : {};
  const rawPlugins = Array.isArray(oclif.plugins) ? oclif.plugins : [];
  const dependencies = isRecord(pjson.dependencies)
    ? Object.fromEntries(Object.entries(pjson.dependencies).filter((e): e is [string, string] => typeof e[1] === 'string'))
    : {};
  return {
    ...pjson,
    dependencies,
    oclif: { ...oclif, schema: 1, plugins: rawPlugins.map(normalizeEntry).filter((p): p is PluginEntry => p !== undefined) },
  };
}

async function writeStore(options: StoreOptions, store: PluginStore): Promise<void> {
  await fs.mkdir(options.dataDir, { recursive: true });
  const { name: _name, private: _private, ...rest } = store;
  await fs.writeFile(
    storePath(options.dataDir),
    `${JSON.stringify({ name: options.cliName, private: true, ...rest }, null, 2)}\n`,
  );
}

/** npm needs a package.json in its cwd before it will install into it. */
async function ensureStore(options: StoreOptions): Promise<PluginStore> {
  const store = await readStore(options.dataDir);
  if (!(await exists(storePath(options.dataDir)))) await writeStore(options, store);
  return store;
}

async function saveEntry(options: StoreOptions, entry: PluginEntry): Promise<void> {
  const store = await readStore(options.dataDir);
  const others = store.oclif.plugins.filter(
    (p) => p.name !== entry.name && !(p.type === 'link' && entry.type === 'link' && path.resolve(p.root) === path.resolve(entry.root)),
  );
  await writeStore(options, { ...store, oclif: { ...store.oclif, plugins: [...others, entry] } });
}

async function dropEntry(options: StoreOptions, name: string): Promise<void> {
  const store = await readStore(options.dataDir);
  const dependencies = { ...store.dependencies };
  delete dependencies[name];
  await writeStore(options, {
    ...store,
    dependencies,
    oclif: { ...store.oclif, plugins: store.oclif.plugins.filter((p) => p.name !== name) },
  });
}

// ---------------------------------------------------------------------------
// npm
// ---------------------------------------------------------------------------

/**
 * The user's own npm. Arguments are passed as an argv array, never through a
 * shell, except on Windows where npm is a .cmd file that Node will only run
 * through one — there every argument has already passed parsePluginSpec.
 */
export const systemNpm: NpmRunner = (args, cwd) =>
  new Promise((resolve, reject) => {
    const windows = process.platform === 'win32';
    const child = spawn(windows ? 'npm.cmd' : 'npm', args, { cwd, shell: windows, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `npm ${args[0]} exited with code ${String(code)}`));
    });
  });

const registryHas = (npm: NpmRunner, cwd: string) => async (name: string): Promise<boolean> => {
  try {
    await npm(['view', name, 'name'], cwd);
    return true;
  } catch {
    return false;
  }
};

const NPM_FLAGS = ['--omit=dev', '--no-audit', '--no-fund', '--save'];

// ---------------------------------------------------------------------------
// Plugin manifests
// ---------------------------------------------------------------------------

interface PluginPackage {
  name: string;
  version?: string;
  isOclifPlugin: boolean;
}

async function readPluginPackage(dir: string): Promise<PluginPackage | undefined> {
  const file = path.join(dir, 'package.json');
  if (!(await exists(file))) return undefined;
  const raw = await readJson(file);
  if (!isRecord(raw) || typeof raw.name !== 'string') return undefined;
  return {
    name: raw.name,
    version: typeof raw.version === 'string' ? raw.version : undefined,
    isOclifPlugin: isRecord(raw.oclif),
  };
}

const installedRoot = (dataDir: string, name: string): string => path.join(dataDir, 'node_modules', ...name.split('/'));

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

export async function installPlugin(input: string, options: StoreOptions): Promise<InstalledPlugin> {
  const spec = parsePluginSpec(input);
  const npm = options.npm ?? systemNpm;
  const packageExists = options.packageExists ?? registryHas(npm, options.dataDir);

  const expanded = unfriendlyName(spec.name, options.scope);
  const name = expanded && (await packageExists(expanded)) ? expanded : spec.name;

  if ((options.corePlugins ?? []).includes(name)) {
    throw new BusinessError(`${name} is already part of seans-mfe-tool; there is nothing to install`, 'PLUGIN_IS_CORE', { name });
  }

  await ensureStore(options);
  try {
    await npm(['install', ...NPM_FLAGS, `${name}@${spec.tag}`], options.dataDir);
  } catch (error) {
    throw new SystemError(`npm could not install ${name}@${spec.tag}`, error instanceof Error ? error : undefined);
  }

  const pkg = await readPluginPackage(installedRoot(options.dataDir, name));
  if (!pkg?.isOclifPlugin) {
    await npm(['uninstall', '--no-audit', '--no-fund', name], options.dataDir).catch(() => undefined);
    await dropEntry(options, name);
    throw new ValidationError(
      `${name} is not an oclif plugin (its package.json has no "oclif" section), so it was removed again`,
      'plugin',
      'oclif-plugin',
    );
  }

  await saveEntry(options, { name, tag: spec.tag, type: 'user' });
  return { name, tag: spec.tag, type: 'user', version: pkg.version };
}

export async function linkPlugin(dir: string, options: StoreOptions): Promise<LinkedPlugin> {
  const root = path.resolve(dir);
  const pkg = await readPluginPackage(root);
  if (!pkg) {
    throw new ValidationError(`${root} has no package.json with a name`, 'path', 'plugin-directory');
  }
  if (!pkg.isOclifPlugin) {
    throw new ValidationError(`${pkg.name} at ${root} is not an oclif plugin (no "oclif" section in package.json)`, 'path', 'oclif-plugin');
  }
  if ((options.corePlugins ?? []).includes(pkg.name)) {
    throw new BusinessError(`${pkg.name} is already part of seans-mfe-tool`, 'PLUGIN_IS_CORE', { name: pkg.name });
  }
  await saveEntry(options, { name: pkg.name, type: 'link', root });
  return { name: pkg.name, type: 'link', root, version: pkg.version };
}

/** By installed name, by the bare name it was installed as, or — for a link — by its directory. */
function findEntry(store: PluginStore, input: string, scope: string | undefined): PluginEntry | undefined {
  const expanded = unfriendlyName(input, scope);
  return (
    store.oclif.plugins.find((p) => p.name === input) ??
    store.oclif.plugins.find((p) => expanded !== undefined && p.name === expanded) ??
    store.oclif.plugins.find((p) => p.type === 'link' && path.resolve(p.root) === path.resolve(input))
  );
}

export async function uninstallPlugin(input: string, options: StoreOptions): Promise<{ name: string; type: 'user' | 'link' }> {
  const store = await readStore(options.dataDir);
  const entry = findEntry(store, input, options.scope);
  if (!entry) {
    throw new BusinessError(`No installed or linked plugin matches "${input}"`, 'PLUGIN_NOT_INSTALLED', { input });
  }
  if (entry.type === 'user') {
    const npm = options.npm ?? systemNpm;
    try {
      await npm(['uninstall', '--no-audit', '--no-fund', entry.name], options.dataDir);
    } catch (error) {
      throw new SystemError(`npm could not uninstall ${entry.name}`, error instanceof Error ? error : undefined);
    }
  }
  await dropEntry(options, entry.name);
  return { name: entry.name, type: entry.type };
}

export async function listPlugins(options: StoreOptions): Promise<ListedPlugin[]> {
  const store = await readStore(options.dataDir);
  const listed = await Promise.all(
    store.oclif.plugins.map(async (p): Promise<ListedPlugin> => {
      const root = p.type === 'link' ? p.root : installedRoot(options.dataDir, p.name);
      const version = (await readPluginPackage(root))?.version;
      return p.type === 'link'
        ? { name: p.name, type: 'link', version, root }
        : { name: p.name, type: 'user', version, tag: p.tag, root };
    }),
  );
  return listed.sort((a, b) => a.name.localeCompare(b.name));
}
