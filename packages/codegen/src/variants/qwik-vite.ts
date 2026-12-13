/**
 * Qwik + Vite (ADR-132).
 *
 * The first variant not built by rspack or webpack, and the first not built
 * into a Module Federation container by its bundler:
 *
 *   - Vite, because Qwik's optimizer — which splits every `$` boundary into a
 *     lazily loaded chunk — ships as a Vite plugin. A Qwik component does not
 *     run until it has been through it.
 *   - The container is a generated file, `public/remoteEntry.js`, in the
 *     shape the Rust browser build already uses (ADR-100): `get('./App')`
 *     imports the `remote.js` Vite builds. Nothing is shared: a Qwik remote
 *     carries its own core, and Qwik's lazy chunks resolve against its own
 *     build.
 *   - The runtime cannot render Qwik, so the MFE compiles its own host
 *     (`qwik-host.tsx`, generator-owned) and the generated mfe.ts injects it.
 *   - Tests run in Vitest, because the optimizer is a Vite plugin
 *     (`testRunner: 'vitest'`).
 */

import type { CodegenVariant, GenPlanContext } from './types';
import { escapeCapabilityName } from './shared';

/** Capability metadata for the standalone dev entry (see react-rspack). */
function capabilityMetadata(ctx: GenPlanContext): Record<string, unknown> {
  return {
    capabilities: ctx.domainCapabilities.map((name) => {
      const entry = ctx.manifest.capabilities.find((c) => Object.keys(c).includes(name));
      const config = entry?.[name] as unknown as Record<string, unknown> | undefined;
      return {
        className: name,
        displayName: (config?.displayName as string | undefined) || name,
        icon: (config?.icon as string | undefined) || '📦',
      };
    }),
  };
}

const PLATFORM_DIR = 'src/platform/base-mfe';

export const qwikVite: CodegenVariant = {
  id: 'qwik-vite',
  framework: 'qwik',
  bundler: 'vite',
  templateDirName: 'base-mfe-qwik',
  // Qwik JSX: `jsxImportSource: @builder.io/qwik`, bundler module resolution.
  ownsRootTsconfig: true,
  testRunner: 'vitest',
  rootHtmlEntry: true,

  featureFiles: (name) => ({
    component: `${name}.tsx`,
    componentTemplate: 'feature.tsx.ejs',
    spec: `${name}.test.tsx`,
    specTemplate: 'feature.test.tsx.ejs',
  }),

  // A Qwik component is a `component$(...)` bound to a const.
  implementedPatterns: (name) => {
    const n = escapeCapabilityName(name);
    return [
      new RegExp(`export\\s+(?:default\\s+)?(?:const|let|var|function)\\s+${n}\\b`),
      new RegExp(`export\\s+default\\s+${n}\\b`),
      new RegExp(`export\\s*\\{[^}]*\\b${n}\\b[^}]*\\}`),
    ];
  },

  remoteEntry: { template: 'features/remote.tsx.ejs', out: 'src/remote.tsx' },
  slots: { template: 'slots.tsx.ejs', out: 'src/slots.tsx' },

  specs: [
    { template: 'package.json.ejs', out: 'package.json', owner: 'developer' },
    // `.mts`: the package stays CommonJS for the BFF's ts-node server, and a
    // `.ts` config in a CommonJS package is loaded as CommonJS — which hands
    // Vite the optimizer's CJS build, and that fails at startup.
    { template: 'vite.config.mts.ejs', out: 'vite.config.mts', owner: 'developer' },
    { template: 'tsconfig.json.ejs', out: 'tsconfig.json', owner: 'developer' },

    // The platform's Qwik host and its proof — generator-owned, like mfe.ts.
    { template: 'qwik-host.tsx.ejs', out: `${PLATFORM_DIR}/qwik-host.tsx`, owner: 'generator' },
    { template: 'qwik-host.test.tsx.ejs', out: `${PLATFORM_DIR}/qwik-host.test.tsx`, owner: 'generator' },
    { template: 'qwik-env.d.ts.ejs', out: `${PLATFORM_DIR}/qwik-env.d.ts`, owner: 'generator' },

    // The federation container. Generator-owned: its scope is the manifest's
    // name, and a hand edit that changed it would orphan every composition.
    { template: 'public/remoteEntry.js.ejs', out: 'public/remoteEntry.js', owner: 'generator' },

    // Platform-produced artifact lists — see the note in react-rspack.
    { template: '.gitignore.ejs', out: '.gitignore', owner: 'generator' },
    { template: '.dockerignore.ejs', out: '.dockerignore', owner: 'generator' },

    // Entry files — the standalone dev page, user-owned once seeded.
    { template: 'index.html.ejs', out: 'index.html', owner: 'developer' },
    { template: 'App.tsx.ejs', out: 'src/App.tsx', owner: 'developer' },
    {
      template: 'index.tsx.ejs',
      out: 'src/index.tsx',
      owner: 'developer',
      vars: (c) => capabilityMetadata(c as GenPlanContext),
    },
  ],
};
