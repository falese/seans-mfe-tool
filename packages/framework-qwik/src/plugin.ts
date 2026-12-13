/**
 * QwikVitePlugin — concrete BaseFrameworkPlugin for Qwik + Vite
 * (ADR-036, ADR-132).
 *
 * The first built-in lane not driven by rspack or webpack. Qwik's optimizer —
 * which splits every `$` boundary into its own lazily loaded chunk — is a Vite
 * plugin, so Vite builds the MFE and serves it in development. The federation
 * container is not the bundler's: the generator writes `public/remoteEntry.js`,
 * which Vite copies beside the `remote.js` it builds. So this plugin drives
 * Vite where the others drive rspack, and has nothing to share.
 */

import { execSync } from 'child_process';
import { registerVariant, qwikVite } from '@seans-mfe/codegen';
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

export class QwikVitePlugin extends BaseFrameworkPlugin {
  readonly id = 'qwik-vite';
  readonly displayName = 'Qwik + Vite';
  readonly framework = 'qwik';
  readonly bundler = 'vite';
  /** React 3001, Angular 3101, Solid 3201; 3301 lets all four run side by side. */
  readonly defaultPort = 3301;
  readonly directoryStructure = ['src', 'src/features', 'public'];

  /**
   * Register this plugin's codegen contribution (ADR-097). The variant lives
   * in `@seans-mfe/codegen` beside the other built-ins so the generator stays
   * runnable with no plugin loaded (ADR-061).
   */
  registerCodegen(): void {
    registerVariant(qwikVite);
  }

  getTestExtension(): string {
    return '.test.tsx';
  }

  /**
   * Nothing. A Qwik remote is its own container root and its lazy chunks
   * resolve against its own build, so there is no singleton for a host to
   * provide — and the generated container's `init` ignores the share scope.
   */
  getSharedDependencies(_manifest: unknown): SharedDep[] {
    return [];
  }

  /**
   * Node and npm. Vite is a devDependency of the generated MFE and runs
   * through npx, so there is no global tool to check for. Vite 7 needs Node
   * 20.19 or later; the generated package.json's `engines` says so.
   */
  async checkEnvironment(): Promise<EnvCheckResult[]> {
    return [
      checkTool('node', '>=20', 'node --version', 'https://nodejs.org'),
      checkTool('npm', '>=9', 'npm --version'),
    ];
  }

  async startDevServer(_manifest: unknown, opts: { port: number; cwd: string }): Promise<DevServerHandle> {
    const { spawn } = await import('child_process');
    const proc = spawn('npx', ['vite', '--port', String(opts.port), '--strictPort'], {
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
      execSync('npx --no-install vite build --mode production', {
        cwd: opts.cwd,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      return { success: true, artifacts: [opts.outputDir], duration_ms: Date.now() - start, warnings: [], errors: [] };
    } catch (err: unknown) {
      // Vite reports to stderr and the optimizer to stdout; read both.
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
      // Unprivileged nginx: non-root, port 8080 (ADR-044) — as the other web lanes.
      // The shared nginx config serves remote.js uncached, like remoteEntry.js.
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
