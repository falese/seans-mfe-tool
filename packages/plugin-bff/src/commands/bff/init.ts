import { Args, Flags } from '@oclif/core';
import chalk = require('chalk');
import * as fs from 'fs-extra';
import * as path from 'path';
import { execSync } from 'child_process';
import * as yaml from 'js-yaml';
import { processTemplates } from '../../utils/templateProcessor';
import { BaseCommand } from '@seans-mfe/oclif-base';
import { SystemError, ValidationError } from '@seans-mfe/contracts';
import { addMeshDependencies, ensureMockSwitchFiles } from '../../shared';
import type { BFFCommandOptions, MFEManifest, TemplateSource, TemplateVars } from '../../shared';
import type { BffInitResult, PlannedChange } from '../../types';
import { DEPENDENCY_VERSIONS, DEFAULT_MESH_PLUGINS, DEFAULT_MESH_TRANSFORMS } from '@seans-mfe/codegen';

export async function bffInitCommand(name: string | undefined, options: BFFCommandOptions & { dryRun?: boolean } = {}): Promise<BffInitResult> {
  try {
    const isAddToExisting = !name;
    const targetDir = isAddToExisting
      ? process.cwd()
      : path.resolve(process.cwd(), name);

    // Demo mode is declared in the manifest, not by a flag — the `data:` block
    // *is* the Mesh config (ADR-012), so the switch has exactly one home. A new
    // standalone project scaffolds from the template with it off; `bff:build`
    // picks it up the moment the developer turns it on (ADR-052, #199).
    let mockSwitchEnabled = false;

    if (isAddToExisting) {
      console.log(chalk.blue('Adding BFF to existing project...'));
      const manifestPath = path.join(targetDir, 'mfe-manifest.yaml');
      if (!await fs.pathExists(manifestPath)) {
        throw new ValidationError(
          'No mfe-manifest.yaml found. Run this command in an MFE project directory or provide a name for a new project.',
          'mfe-manifest.yaml',
          'exists',
        );
      }
      const existing = yaml.load(await fs.readFile(manifestPath, 'utf8')) as MFEManifest | undefined;
      mockSwitchEnabled = !!existing?.data?.mockSwitch?.enabled;
    } else {
      console.log(chalk.blue(`Creating BFF project "${name}"...`));
    }

    // 3 levels up from src/commands/bff/ (or dist/commands/bff/) reaches the project root
    // Templates ship with this plugin: from src/commands/bff (or dist/commands/bff),
    // three levels up is the package root, then templates/.
    const templateDir = path.resolve(__dirname, '..', '..', '..', 'templates');

    if (!await fs.pathExists(templateDir)) {
      throw new SystemError(`BFF template directory not found: ${templateDir}`);
    }

    const port = options.port || 3000;
    const specs = options.specs || [];
    const includeStatic = options.static !== false && !isAddToExisting;

    const sources: TemplateSource[] = specs.length > 0
      ? specs.map((spec) => ({
          name: path.basename(spec, path.extname(spec)).replace(/[^a-zA-Z0-9]/g, '') + 'API',
          spec: spec
        }))
      : [{ name: 'DefaultAPI', spec: './specs/api.yaml' }];

    const templateVars: TemplateVars = {
      name: name || path.basename(targetDir),
      version: options.version || '1.0.0',
      port,
      type: isAddToExisting ? 'feature' : 'bff',
      includeStatic,
      // bff:init is not told the MFE's bundler, so it names no tool.
      devServer: "the MFE's own dev server",
      sources,
      transforms: [],
      plugins: [],
      playground: true,
      bffEndpoint: '/graphql',
      dependencyVersions: DEPENDENCY_VERSIONS,
      meshPlugins: {
        responseCache: DEFAULT_MESH_PLUGINS.responseCache,
        prometheus: null,
        opentelemetry: null,
      },
      meshTransforms: {
        namingConvention: DEFAULT_MESH_TRANSFORMS.namingConvention,
        rateLimit: null,
        filterSchema: null,
        customTransforms: [],
      },
      browserBuild: null,
    };

    if (options.dryRun) {
      const plannedChanges: PlannedChange[] = [
        { op: 'create', target: 'server.ts', detail: 'Express + Mesh server' },
        { op: 'create', target: 'Dockerfile', detail: 'Production container' },
        { op: 'create', target: 'docker-compose.yaml', detail: 'Local dev setup' },
        { op: 'create', target: 'specs/', detail: 'OpenAPI specs directory' },
        ...(isAddToExisting
          ? [{ op: 'overwrite' as const, target: 'package.json', detail: 'Add Mesh dependencies' }]
          : [
              { op: 'create' as const, target: 'mfe-manifest.yaml', detail: 'DSL config' },
              { op: 'create' as const, target: 'package.json', detail: 'Mesh dependencies' },
            ]),
        ...(mockSwitchEnabled
          ? [
              {
                op: 'create' as const,
                target: 'mock-switch.js',
                detail: 'demo-mode composer (ADR-052)',
              },
              {
                op: 'create' as const,
                target: 'mocks.json',
                detail: 'demo-mode fixtures — kept if already present',
              },
            ]
          : []),
      ];
      console.log(chalk.yellow('\n[DRY RUN] Would create:'));
      for (const c of plannedChanges) {
        console.log(`  ${c.op} ${c.target}${c.detail ? ` — ${c.detail}` : ''}`);
      }
      return {
        name: name || path.basename(targetDir),
        port,
        sources: sources.map((s) => s.spec),
        generatedFiles: [],
        dryRun: true,
        plannedChanges,
      };
    }

    if (!isAddToExisting) {
      await fs.ensureDir(targetDir);
    }

    console.log(chalk.blue('\nGenerating BFF files...'));

    const filesToCopy = [
      'server.ts.ejs',
      'Dockerfile.ejs',
      'docker-compose.yaml.ejs',
      'README.md.ejs',
      '.gitignore'
    ];

    if (!isAddToExisting) {
      filesToCopy.push('package.json.ejs', 'tsconfig.json', 'mfe-manifest.yaml.ejs');
    }

    for (const file of filesToCopy) {
      const srcPath = path.join(templateDir, file);
      if (await fs.pathExists(srcPath)) {
        const destPath = path.join(targetDir, file);
        await fs.copy(srcPath, destPath);
      }
    }

    const specsDir = path.join(targetDir, 'specs');
    await fs.ensureDir(specsDir);

    await processTemplates(targetDir, templateVars);

    const demoModeFiles = mockSwitchEnabled ? await ensureMockSwitchFiles(targetDir) : [];

    if (isAddToExisting) {
      await addMeshDependencies(targetDir);
    }

    if (!isAddToExisting) {
      console.log(chalk.blue('\nInstalling dependencies...'));
      execSync('npm install', {
        cwd: targetDir,
        stdio: 'inherit',
        env: { ...process.env, ADBLOCK: '1', DISABLE_OPENCOLLECTIVE: '1' }
      });
    }

    console.log(chalk.green('\n✓ BFF initialized successfully!'));

    console.log('\nGenerated files:');
    console.log('  server.ts           - Express + Mesh server');
    console.log('  Dockerfile          - Production container');
    console.log('  docker-compose.yaml - Local development');
    if (!isAddToExisting) {
      console.log('  mfe-manifest.yaml   - DSL configuration');
      console.log('  package.json        - Dependencies');
    }
    console.log('  specs/              - OpenAPI specifications');
    if (mockSwitchEnabled) {
      console.log('  mock-switch.js      - Demo-mode composer (ADR-052)');
      console.log('  mocks.json          - Demo-mode fixtures (yours to edit)');
    }

    console.log('\nNext steps:');
    if (!isAddToExisting) {
      console.log(chalk.blue(`1. cd ${name}`));
      console.log(chalk.blue('2. Add your OpenAPI spec(s) to specs/ directory'));
    } else {
      console.log(chalk.blue('1. Add your OpenAPI spec(s) to specs/ directory'));
    }
    console.log(chalk.blue(`${isAddToExisting ? '2' : '3'}. Update data: section in mfe-manifest.yaml`));
    console.log(chalk.blue(`${isAddToExisting ? '3' : '4'}. Run: npm run dev`));
    console.log(`\nGraphQL endpoint will be at: http://localhost:${port}/graphql`);

    return {
      name: name || path.basename(targetDir),
      port,
      sources: sources.map((s) => s.spec),
      generatedFiles: ['server.ts', 'Dockerfile', 'docker-compose.yaml', 'specs/', ...demoModeFiles],
      dryRun: false,
    };

  } catch (error) {
    console.error(chalk.red('\n✗ BFF init failed:'));
    console.error(chalk.red((error as Error).message));
    throw error;
  }
}

export default class BffInit extends BaseCommand<BffInitResult> {
  static description = 'Initialize a new BFF project or add BFF to existing project'

  static examples = [
    '# Create new standalone BFF project\n$ seans-mfe-tool bff:init my-bff --specs ./specs/users.yaml ./specs/orders.yaml',
    '# Add BFF to existing MFE project\n$ cd my-existing-remote && seans-mfe-tool bff:init',
    '# Create BFF without static asset serving (pure API gateway)\n$ seans-mfe-tool bff:init api-gateway --specs ./api.yaml --no-static\n\nFollowing ADR-012: GraphQL Mesh with DSL-embedded configuration',
  ]

  static args = {
    name: Args.string({ description: 'BFF project name (optional — omit to add to existing project)', required: false }),
  }

  static flags = {
    ...BaseCommand.baseFlags,
    port: Flags.string({
      char: 'p',
      description: 'Port number for the BFF server',
      default: '3000',
    }),
    specs: Flags.string({
      char: 's',
      description: 'OpenAPI specification file(s)',
      multiple: true,
    }),
    'no-static': Flags.boolean({
      description: 'Create standalone BFF without static asset serving',
      default: false,
    }),
    'project-version': Flags.string({
      char: 'v',
      description: 'Project version',
      default: '1.0.0',
    }),
    'dry-run': Flags.boolean({
      char: 'd',
      description: 'Preview changes without writing',
      default: false,
    }),
  }

  protected async runCommand(): Promise<BffInitResult> {
    const { args, flags } = await this.parse(BffInit)
    return bffInitCommand(args.name, {
      port: flags.port ? parseInt(flags.port, 10) : 3000,
      specs: flags.specs,
      static: !flags['no-static'],
      version: flags['project-version'],
      dryRun: flags['dry-run'],
    })
  }
}
