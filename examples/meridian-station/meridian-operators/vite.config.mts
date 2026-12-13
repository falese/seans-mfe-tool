/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { qwikVite } from '@builder.io/qwik/optimizer';

/**
 * Vite + the Qwik optimizer (ADR-132).
 *
 * Two entries: index.html, the standalone dev page, and src/remote.tsx, the
 * module a shell composes. The shell does not load remote.js directly — it
 * loads public/remoteEntry.js (generated), a Module Federation container
 * whose `./App` imports remote.js. Vite copies public/ verbatim, so the
 * container sits beside remote.js in dist/.
 *
 * `csr: true` — the shell mounts remotes into elements it already owns, so
 * there is no server render for Qwik to resume.
 */

/** In dev there is no built remote.js: serve src/remote.tsx under that name. */
function devRemote(): Plugin {
  return {
    name: 'smt-dev-remote',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url === '/remote.js') req.url = '/src/remote.tsx';
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [qwikVite({ csr: true }), devRemote()],
  resolve: {
    // @seans-mfe-tool/runtime is CommonJS, and Vite converts CommonJS only
    // under node_modules. Installed from a `file:` path it is a symlink whose
    // real path is outside node_modules, so without this Rollup reads it as
    // ES source and finds no exports. (rspack interops either way, which is
    // why the other lanes never needed it.)
    preserveSymlinks: true,
  },
  server: {
    port: 5010,
    host: '0.0.0.0',
    // A shell on another origin imports this MFE's modules.
    cors: true,
  },
  preview: {
    port: 5010,
    cors: true,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    // Qwik inserts no modulepreload of its own, and the polyfill would run in
    // the shell's page, not this MFE's.
    modulePreload: false,
    rollupOptions: {
      input: { index: 'index.html', remote: 'src/remote.tsx' },
      // Keep remote.js's exports (handles, mfe, the capabilities): nothing in
      // this build imports them, so Rollup would otherwise drop them.
      preserveEntrySignatures: 'exports-only',
      output: {
        // remote.js has a fixed name — the container imports it by that name,
        // and it is served no-cache like remoteEntry.js. Everything it loads
        // is content-hashed.
        entryFileNames: (chunk) => (chunk.name === 'remote' ? 'remote.js' : 'assets/[name]-[hash].js'),
        chunkFileNames: 'assets/[name]-[hash].js',
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // Qwik schedules DOM work on requestAnimationFrame, which jsdom only
    // provides when it pretends to be visual.
    environmentOptions: { jsdom: { pretendToBeVisual: true } },
    // `npm run test:contract` sets SMT_CONTRACT: the BFF's contract tests call
    // real upstreams through Mesh, so they run on demand, not with `npm test`.
    include: process.env.SMT_CONTRACT ? ['src/**/contract/*.contract.ts'] : ['src/**/*.test.{ts,tsx}'],
    // One graphql. Vite resolves a bare `graphql` through its `module` field
    // (index.mjs) while Mesh's CommonJS packages require index.js, and the
    // contract tests then fail on "Cannot use GraphQLScalarType from another
    // module or realm". Pin it to the CommonJS entry Mesh uses.
    alias: [{ find: /^graphql$/, replacement: 'graphql/index.js' }],
  },
});
