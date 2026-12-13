/**
 * QwikVitePlugin — concrete plugin tests (ADR-036, ADR-132).
 */

import { BaseFrameworkPlugin } from '@seans-mfe/contracts';
import { findVariant, DEPENDENCY_VERSIONS } from '@seans-mfe/codegen';
import { QwikVitePlugin } from '@seans-mfe/framework-qwik';

describe('QwikVitePlugin', () => {
  const plugin = new QwikVitePlugin();

  it('extends BaseFrameworkPlugin', () => {
    expect(plugin).toBeInstanceOf(BaseFrameworkPlugin);
  });

  describe('identity', () => {
    it('has correct id', () => expect(plugin.id).toBe('qwik-vite'));
    it('has correct displayName', () => expect(plugin.displayName).toBe('Qwik + Vite'));
    it('has correct framework', () => expect(plugin.framework).toBe('qwik'));
    it('has correct bundler', () => expect(plugin.bundler).toBe('vite'));
    it('is the primary web build', () => expect(plugin.targetId).toBe('web'));
  });

  describe('scaffold', () => {
    // Distinct from React (3001), Angular (3101) and Solid (3201).
    it('defaults to port 3301', () => expect(plugin.defaultPort).toBe(3301));

    it('creates the same directories the React lane does', () => {
      expect(plugin.directoryStructure).toEqual(['src', 'src/features', 'public']);
    });
  });

  describe('codegen', () => {
    it('uses .test.tsx test extension', () => {
      expect(plugin.getTestExtension()).toBe('.test.tsx');
    });

    it('registers the qwik-vite variant as its own (ADR-097)', () => {
      plugin.registerCodegen();
      expect(findVariant('qwik-vite')?.framework).toBe('qwik');
      expect(findVariant('qwik-vite')?.testRunner).toBe('vitest');
    });

    it('shares nothing — a Qwik remote carries its own core', () => {
      expect(plugin.getSharedDependencies({})).toEqual([]);
      expect(DEPENDENCY_VERSIONS.qwik.qwik).toMatch(/^~1\./);
    });
  });

  describe('environment', () => {
    it('checks node and npm — vite is a project devDependency, not a global tool', async () => {
      const tools = (await plugin.checkEnvironment()).map((c) => c.tool);
      expect(tools).toEqual(['node', 'npm']);
    });

    it('node check passes in this environment', async () => {
      const node = (await plugin.checkEnvironment()).find((c) => c.tool === 'node');
      expect(node!.ok).toBe(true);
    });
  });

  describe('build', () => {
    it('reports a failed build as errors, never a throw', async () => {
      // An empty directory has no vite or index.html: the build fails, and the
      // contract says that is a BuildResult with something to act on.
      const os = await import('os');
      const fs = await import('fs');
      const path = await import('path');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qwik-build-'));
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
    it('returns the same hardened, non-root nginx strategy as the other web lanes', () => {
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
