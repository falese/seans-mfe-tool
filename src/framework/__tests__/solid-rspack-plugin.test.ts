/**
 * SolidRspackPlugin — concrete plugin tests (ADR-036, ADR-130).
 */

import { BaseFrameworkPlugin } from '@seans-mfe/contracts';
import { findVariant, DEPENDENCY_VERSIONS } from '@seans-mfe/codegen';
import { SolidRspackPlugin } from '@seans-mfe/framework-solid';

describe('SolidRspackPlugin', () => {
  const plugin = new SolidRspackPlugin();

  it('extends BaseFrameworkPlugin', () => {
    expect(plugin).toBeInstanceOf(BaseFrameworkPlugin);
  });

  describe('identity', () => {
    it('has correct id', () => expect(plugin.id).toBe('solid-rspack'));
    it('has correct displayName', () => expect(plugin.displayName).toBe('Solid + rspack'));
    it('has correct framework', () => expect(plugin.framework).toBe('solid'));
    it('has correct bundler', () => expect(plugin.bundler).toBe('rspack'));
    it('is the primary web build', () => expect(plugin.targetId).toBe('web'));
  });

  describe('scaffold', () => {
    // Distinct from React (3001) and Angular (3101) so all three lanes run side by side.
    it('defaults to port 3201', () => expect(plugin.defaultPort).toBe(3201));

    it('creates the same directories the React lane does', () => {
      expect(plugin.directoryStructure).toEqual(['src', 'src/features', 'public']);
    });
  });

  describe('codegen', () => {
    it('uses .test.tsx test extension', () => {
      expect(plugin.getTestExtension()).toBe('.test.tsx');
    });

    it('registers the solid-rspack variant as its own (ADR-097)', () => {
      plugin.registerCodegen();
      expect(findVariant('solid-rspack')?.framework).toBe('solid');
    });

    it('shares solid-js and its subpaths as singletons at the catalog version', () => {
      const deps = plugin.getSharedDependencies({});
      expect(deps.map((d) => d.name).sort()).toEqual(['solid-js', 'solid-js/store', 'solid-js/web']);
      for (const d of deps) {
        expect(d.singleton).toBe(true);
        expect(d.requiredVersion).toBe(DEPENDENCY_VERSIONS.solid.solidJs);
      }
    });
  });

  describe('environment', () => {
    it('checks node, npm, and rspack', async () => {
      const tools = (await plugin.checkEnvironment()).map((c) => c.tool);
      expect(tools).toEqual(['node', 'npm', 'rspack']);
    });

    it('node check passes in this environment', async () => {
      const node = (await plugin.checkEnvironment()).find((c) => c.tool === 'node');
      expect(node!.ok).toBe(true);
    });
  });

  describe('build', () => {
    it('reports a failed build as errors, never a throw', async () => {
      // An empty directory has no rspack config: the build fails, and the
      // contract says that is a BuildResult with something to act on.
      const os = await import('os');
      const fs = await import('fs');
      const path = await import('path');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solid-build-'));
      try {
        const result = await plugin.buildProduction({}, { cwd: dir, outputDir: path.join(dir, 'dist') });
        expect(result.success).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
        expect(result.errors[0].message.length).toBeGreaterThan(0);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }, 60000);
  });

  describe('docker', () => {
    it('returns the same hardened, non-root nginx strategy as the React lane', () => {
      const strategy = plugin.getDockerStrategy({});
      expect(strategy.runtimeImage).toBe('nginxinc/nginx-unprivileged:alpine');
      expect(strategy.needsCliBuilder).toBe(true);
      expect(strategy.buildCommands).toEqual(['npm ci', 'npm run build']);
      expect(strategy.expose).toBe(8080);
      expect(strategy.healthcheck).toContain('/health');
      expect(strategy.configFiles?.[0]).toMatchObject({
        from: 'cli-builder',
        dest: '/etc/nginx/conf.d/default.conf',
      });
    });
  });
});
