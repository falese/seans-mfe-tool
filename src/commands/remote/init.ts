import { Args, Flags } from '@oclif/core';
import * as fs from 'fs-extra';
import * as path from 'path';
import chalk = require('chalk');
import { createMinimalManifest, writeManifest, generateEndpoints } from '@seans-mfe/dsl';
import { BaseCommand } from '../../oclif/BaseCommand';
import { BusinessError, SystemError } from '@seans-mfe/contracts';
import { loadFrameworkPlugin, assertServesHttp } from '../../framework/loader';
import { withSwiftTarget } from '../../targets/swift';
import { withRustTarget } from '../../targets/rust';
import type { RemoteInitResult, PlannedChange } from '../../oclif/results';
import type { RemoteInitOptions, DSLManifest } from '@seans-mfe/dsl';

export async function remoteInitCommand(
  name: string,
  options: RemoteInitOptions & {
    dryRun?: boolean;
    framework?: string;
    swift?: boolean;
    rust?: boolean;
    /** Host namespaces this MFE works in (ADR-107). */
    hosts?: string[];
  } = {}
): Promise<RemoteInitResult> {
  const frameworkName = options.framework ?? 'react';
  const plugin = loadFrameworkPlugin(frameworkName);
  // remote:init scaffolds an HTTP-served MFE; a secondary target is added to
  // an existing one with `remote:generate --swift` / `--rust` (ADR-095).
  assertServesHttp(plugin, 'remote:init');
  const port = options.port || plugin.defaultPort;
  const targetDir = path.resolve(process.cwd(), name);
  const generatedFiles: string[] = [];
  const plannedChanges: PlannedChange[] = [];

  try {
    console.log(chalk.blue(`\nCreating DSL-based ${plugin.displayName} remote MFE: ${name}`));
    console.log(chalk.gray(`Target directory: ${targetDir}`));

    if (await fs.pathExists(targetDir)) {
      if (!options.force) {
        throw new BusinessError(
          `Directory "${name}" already exists. Use --force to overwrite.`,
          'DIR_EXISTS',
          { name, targetDir },
        );
      }
      console.log(chalk.yellow(`⚠ Overwriting existing directory`));
    }

    const manifestFile = path.join(targetDir, 'mfe-manifest.yaml');
    const dirs = [
      targetDir,
      ...plugin.directoryStructure.map(d => path.join(targetDir, d)),
    ];

    if (options.dryRun) {
      for (const d of dirs) {
        plannedChanges.push({ op: 'create', target: path.relative(process.cwd(), d), detail: 'directory' });
      }
      plannedChanges.push({ op: 'create', target: path.relative(process.cwd(), manifestFile) });
      console.log(chalk.yellow('\n[DRY RUN] Would create:'));
      for (const c of plannedChanges) {
        console.log(`  ${c.op} ${c.target}${c.detail ? ` (${c.detail})` : ''}`);
      }
      return { name, port, targetDir, generatedFiles: [], dryRun: true, plannedChanges };
    }

    console.log(chalk.blue('\nCreating project structure...'));
    for (const d of dirs.slice(1)) {
      try {
        await fs.ensureDir(d);
      } catch (err) {
        throw new SystemError(`Failed to create directory: ${d}`, err as Error);
      }
    }

    console.log(chalk.blue('Generating mfe-manifest.yaml...'));
    const manifest = createMinimalManifest(name, {
      type: 'remote',
      language: 'typescript',
      framework: plugin.framework,
      bundler: plugin.bundler,
      hosts: options.hosts,
    });
    const endpoints = generateEndpoints(name, port);
    // `--swift` and `--rust` are additive (ADR-095): each is a SECOND build of
    // this same MFE, from the same capabilities. Neither changes
    // framework/bundler, which still describe the primary web build.
    const base: DSLManifest = { ...manifest, ...endpoints };
    const withSwift: DSLManifest = options.swift ? withSwiftTarget(base) : base;
    const fullManifest: DSLManifest = options.rust ? withRustTarget(withSwift) : withSwift;
    await writeManifest(fullManifest, manifestFile);
    generatedFiles.push(path.relative(process.cwd(), manifestFile));
    console.log(chalk.green('✓ mfe-manifest.yaml'));
    if (options.swift) {
      console.log(chalk.green('✓ targets.swift — a Swift Package will be generated beside the web build'));
    }
    if (options.rust) {
      console.log(chalk.green('✓ targets.rust — a Cargo crate will be generated beside the web build'));
    }

    console.log(chalk.green(`\n✓ ${plugin.displayName} remote MFE manifest created!`));
    console.log(chalk.blue('\nNext steps:'));
    console.log(`  1. ${chalk.cyan(`cd ${name}`)}`);
    if (!options.hosts || options.hosts.length === 0) {
      // ADR-107: mfe:validate and compose both fail until the MFE names a host.
      console.log(chalk.yellow(`⚠ No --host given: add a hosts: list (each shell's control-plane namespace) before composing this MFE`));
    }
    console.log(`  2. Edit ${chalk.cyan('mfe-manifest.yaml')} to add capabilities`);
    console.log(`  3. Run ${chalk.cyan('seans-mfe-tool remote:generate')} to scaffold features and platform files`);
    console.log(`  4. Run ${chalk.cyan('npm install && npm run dev')} to start development`);
    console.log(`\nRemote will be available at: ${chalk.cyan(`http://localhost:${port}`)}`);
    console.log(`remoteEntry.js: ${chalk.cyan(`http://localhost:${port}/remoteEntry.js`)}`);

    return { name, port, targetDir, generatedFiles, dryRun: false };

  } catch (error) {
    console.error(chalk.red(`\n✗ Failed to create ${plugin.displayName} remote MFE:`));
    console.error(chalk.red((error as Error).message));
    throw error;
  }
}

export default class RemoteInit extends BaseCommand<RemoteInitResult> {
  static description = 'Initialize a new DSL-first remote MFE project'

  static examples = [
    '$ seans-mfe-tool remote:init my-feature',
    '$ seans-mfe-tool remote:init my-feature --framework angular',
    '$ seans-mfe-tool remote:init my-feature --framework solid',
    '$ seans-mfe-tool remote:init my-feature --framework qwik',
    '$ seans-mfe-tool remote:init my-feature --swift',
    '$ seans-mfe-tool remote:init my-feature --rust',
    '$ seans-mfe-tool remote:init my-feature --host meridian',
    '$ seans-mfe-tool remote:init my-feature --port 3005',
    '$ seans-mfe-tool remote:init my-feature --dry-run',
  ]

  static args = {
    name: Args.string({ description: 'Remote MFE name', required: true }),
  }

  static flags = {
    ...BaseCommand.baseFlags,
    framework: Flags.string({
      description: 'Framework to use (default: react). Install @seans-mfe/framework-<name> for third-party frameworks.',
      default: 'react',
    }),
    swift: Flags.boolean({
      description:
        'Also emit a Swift Package (native iOS) built from this same manifest. Adds a targets.swift block; ' +
        'the web build is unchanged. Run remote:generate to scaffold it.',
      default: false,
    }),
    rust: Flags.boolean({
      description:
        'Also emit a Cargo crate (native Rust library) built from this same manifest. Adds a targets.rust block; ' +
        'the web build is unchanged. Run remote:generate to scaffold it.',
      default: false,
    }),
    host: Flags.string({
      description:
        "A shell this MFE works in, by that project's control-plane namespace. Repeatable. " +
        'Written to the manifest as hosts:, which mfe:validate and compose require (ADR-107).',
      multiple: true,
    }),
    port: Flags.string({
      char: 'p',
      description: 'Port number for the remote MFE (default: per-framework)',
    }),
    force: Flags.boolean({
      char: 'f',
      description: 'Overwrite existing files',
      default: false,
    }),
    'dry-run': Flags.boolean({
      char: 'd',
      description: 'Preview changes without writing',
      default: false,
    }),
  }

  protected async runCommand(): Promise<RemoteInitResult> {
    const { args, flags } = await this.parse(RemoteInit)
    return remoteInitCommand(args.name, {
      port: flags.port ? parseInt(flags.port, 10) : undefined,
      force: flags.force,
      dryRun: flags['dry-run'],
      framework: flags.framework,
      swift: flags.swift,
      rust: flags.rust,
      hosts: flags.host,
    })
  }
}
