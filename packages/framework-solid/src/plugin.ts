/**
 * SolidRspackPlugin — concrete BaseFrameworkPlugin for Solid + rspack
 * (ADR-036, ADR-130).
 *
 * The build half is rspack, as in the React lane: the difference between the
 * two lanes is in what rspack is told to do with JSX (babel-preset-solid, set
 * in the generated rspack.config.js), not in how the CLI drives rspack. So the
 * dev server, the production build and the container strategy below match
 * ReactRspackPlugin's, and the codegen half — `registerCodegen()` — is where
 * this plugin is actually different.
 */

import { execSync } from 'child_process';
import { registerVariant, solidRspack, frameworkSharedSingletons } from '@seans-mfe/codegen';
import {
  BaseFrameworkPlugin,
  type EnvCheckResult,
  type SharedDep,
  type DockerStrategy,
  type BuildResult,
  type DevServerHandle,
  parseBuildOutput,
} from '@seans-mfe/contracts';

function semverSatisfies(found: string, required: string): boolean {
  const match = found.match(/(\d+)/);
  const reqMatch = required.match(/(\d+)/);
  if (!match || !reqMatch) return false;
  return parseInt(match[1], 10) >= parseInt(reqMatch[1], 10);
}

function checkTool(name: string, required: string, command: string, fix?: string): EnvCheckResult {
  try {
    const output = execSync(command, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
    const version = output.replace(/^v/, '');
    return { tool: name, required, found: version, ok: semverSatisfies(version, required), fix };
  } catch {
    return { tool: name, required, found: null, ok: false, fix };
  }
}

export class SolidRspackPlugin extends BaseFrameworkPlugin {
  readonly id = 'solid-rspack';
  readonly displayName = 'Solid + rspack';
  readonly framework = 'solid';
  readonly bundler = 'rspack';
  /** React is 3001 and Angular 3101; 3201 lets all three run side by side. */
  readonly defaultPort = 3201;
  readonly directoryStructure = ['src', 'src/features', 'public'];

  /**
   * Register this plugin's codegen contribution (ADR-097). The variant lives
   * in `@seans-mfe/codegen` beside the other two built-ins so the generator
   * stays runnable with no plugin loaded (ADR-061).
   */
  registerCodegen(): void {
    registerVariant(solidRspack);
  }

  getTestExtension(): string {
    return '.test.tsx';
  }

  /**
   * The same share map the generated rspack.config.js renders, read from the
   * one table in codegen rather than restated — so this answer and the
   * emitted config cannot disagree on a subpath or a version.
   */
  getSharedDependencies(_manifest: unknown): SharedDep[] {
    return Object.entries(frameworkSharedSingletons(this.framework)).map(([name, requiredVersion]) => ({
      name,
      singleton: true,
      requiredVersion,
      eager: true,
    }));
  }

  async checkEnvironment(): Promise<EnvCheckResult[]> {
    return [
      checkTool('node', '>=18', 'node --version', 'https://nodejs.org'),
      checkTool('npm', '>=9', 'npm --version'),
      checkTool('rspack', '>=0.5', 'npx rspack --version', 'npm i -g @rspack/cli'),
    ];
  }

  async startDevServer(_manifest: unknown, opts: { port: number; cwd: string }): Promise<DevServerHandle> {
    const { spawn } = await import('child_process');
    const proc = spawn('npx', ['rspack', 'serve', '--port', String(opts.port)], {
      cwd: opts.cwd,
      stdio: 'inherit',
      shell: true,
    });
    return {
      url: `http://localhost:${opts.port}`,
      stop: () =>
        new Promise<void>((resolve) => {
          proc.on('close', () => resolve());
          proc.kill('SIGTERM');
        }),
    };
  }

  async buildProduction(_manifest: unknown, opts: { cwd: string; outputDir: string }): Promise<BuildResult> {
    const start = Date.now();
    try {
      execSync('npx rspack build --mode production', {
        cwd: opts.cwd,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      return { success: true, artifacts: [opts.outputDir], duration_ms: Date.now() - start, warnings: [], errors: [] };
    } catch (err: unknown) {
      // rspack writes diagnostics to stdout; read both streams (see ReactRspackPlugin).
      const e = err as { stdout?: string | Buffer; stderr?: string | Buffer; message?: string };
      const output = [e.stdout, e.stderr]
        .map((s) => (s === undefined ? '' : String(s)))
        .filter((s) => s.trim().length > 0)
        .join('\n');
      const errors = parseBuildOutput(output);
      if (errors.length === 0) {
        errors.push({ message: e.message?.trim() || 'Build failed with no diagnostic output', category: 'unknown' });
      }
      return { success: false, artifacts: [], duration_ms: Date.now() - start, warnings: [], errors };
    }
  }

  getDockerStrategy(_manifest: unknown): DockerStrategy {
    return {
      builderImage: 'node:20-slim',
      // Unprivileged nginx: non-root, port 8080 (ADR-044) — as the React lane.
      runtimeImage: 'nginxinc/nginx-unprivileged:alpine',
      buildCommands: ['npm ci', 'npm run build'],
      artifactPaths: ['dist/'],
      cmd: ['nginx', '-g', 'daemon off;'],
      needsCliBuilder: true,
      configFiles: [
        {
          from: 'cli-builder',
          src: '/seans-mfe-tool/dist/codegen/templates/docker/nginx.mfe.conf',
          dest: '/etc/nginx/conf.d/default.conf',
        },
      ],
      expose: 8080,
      healthcheck: 'wget -qO- http://127.0.0.1:8080/health || exit 1',
    };
  }
}
