/**
 * Solid + rspack (ADR-130).
 *
 * Shaped like `react-rspack` — rspack, Module Federation, a `.tsx` component
 * per capability, a standalone dev entry — with three differences, each forced
 * by Solid rather than chosen:
 *
 *   - It owns its root tsconfig. Solid JSX needs `jsx: preserve` and
 *     `jsxImportSource: solid-js`; the BFF's generic tsconfig says
 *     `react-jsx`, so letting it win (as the React variant does) would
 *     type-check every component against React's JSX namespace.
 *   - Its JSX is compiled by babel-preset-solid, in rspack and in Jest. Solid
 *     JSX compiles to DOM templates plus fine-grained effects, not to
 *     createElement calls, so SWC's React transform and ts-jest both produce
 *     code that runs and renders nothing reactive.
 *   - Its slot sugar is a Solid component, not a React one.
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

export const solidRspack: CodegenVariant = {
  id: 'solid-rspack',
  framework: 'solid',
  bundler: 'rspack',
  templateDirName: 'base-mfe-solid',
  ownsRootTsconfig: true,

  featureFiles: (name) => ({
    component: `${name}.tsx`,
    componentTemplate: 'feature.tsx.ejs',
    spec: `${name}.test.tsx`,
    specTemplate: 'feature.test.tsx.ejs',
  }),

  // A Solid component is a function, exported the same ways a React one is.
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
    { template: 'rspack.config.js.ejs', out: 'rspack.config.js', owner: 'developer' },
    { template: 'tsconfig.json.ejs', out: 'tsconfig.json', owner: 'developer' },

    // Platform-produced artifact lists — see the note in react-rspack.
    { template: '.gitignore.ejs', out: '.gitignore', owner: 'generator' },
    { template: '.dockerignore.ejs', out: '.dockerignore', owner: 'generator' },

    // Entry files — the standalone dev shell, user-owned once seeded.
    { template: 'App.tsx.ejs', out: 'src/App.tsx', owner: 'developer' },
    {
      template: 'index.tsx.ejs',
      out: 'src/index.tsx',
      owner: 'developer',
      vars: (c) => capabilityMetadata(c as GenPlanContext),
    },
  ],
};
