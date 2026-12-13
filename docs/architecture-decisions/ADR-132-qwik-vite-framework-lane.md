---
id: 0132
title: >-
  Qwik is a fourth built-in web framework — Qwik 1.x on Vite, behind a generated federation
  container, mounted through a host the MFE compiles for itself
status: Implemented
date: 2026-12-13
deciders: [sean]
area: Codegen / framework / polyglot
enforcement: code
tags: [codegen, framework, plugin, runtime, qwik, vite, module-federation]
relates-to: [36, 44, 56, 58, 60, 61, 93, 97, 100, 130]
supersedes: []
superseded-by: []
implements-pdr: [2]
implemented-by:
  - packages/framework-qwik/src/plugin.ts
  - packages/codegen/src/variants/qwik-vite.ts
  - packages/codegen/templates/base-mfe-qwik/qwik-host.tsx.ejs
  - packages/codegen/templates/base-mfe-qwik/public/remoteEntry.js.ejs
  - packages/codegen/templates/base-mfe-qwik/vite.config.mts.ejs
  - packages/codegen/src/dependencies.ts
  - packages/codegen/src/unified-generator.ts
  - packages/plugin-bff/src/codegen.ts
  - packages/runtime/src/qwik-remote-mfe.ts
  - packages/runtime/src/qwik.ts
  - packages/dsl/src/parser.ts
  - src/framework/loader.ts
  - src/codegen/templates/docker/nginx.mfe.conf
  - src/testgen/emit.ts
verified-by:
  - packages/runtime/src/__tests__/qwik-remote-mfe.test.ts
  - packages/runtime/src/__tests__/boundary.test.ts
  - packages/codegen/src/__tests__/qwik-variant.test.ts
  - src/framework/__tests__/qwik-vite-plugin.test.ts
  - src/commands/__tests__/remote-init-qwik.test.ts
  - src/testgen/__tests__/generate.test.ts
  - check:template-typecheck
tracked-by: []
summary: >-
  `framework: qwik` selects a fourth built-in web lane, `@seans-mfe/framework-qwik` (`qwik-vite`, port
  3301). It is the first lane not built by rspack or webpack: Qwik's optimizer is a Vite plugin, so
  Vite builds the MFE and Vitest runs its tests. The federation container is not the bundler's — the
  generator writes `public/remoteEntry.js`, the shape ADR-100 already uses for WebAssembly, whose
  `./App` imports the `remote.js` Vite builds. Nothing is shared. The runtime cannot render Qwik, so
  `QwikRemoteMFE` (subpath `./qwik`) is handed a `mount` by a generator-owned `qwik-host.tsx` the MFE
  compiles itself, which keeps props in a Qwik store so a re-render updates in place.
rationale-summary: >-
  ADR-036 and ADR-093 said a framework is a plugin plus a variant; ADR-130 proved that for a framework
  that still fit rspack. Qwik does not: a `component$` does not exist until the Qwik optimizer has
  split it, and the optimizer is a Vite plugin. Each choice below follows from that one fact — the
  bundler, the test runner, a container the generator writes because Vite writes none, and a host
  compiled by the MFE because the runtime package never meets the optimizer. Qwik 1.x is pinned
  because Qwik 2 is a release candidate under a different package name and needs Vite 8.
long-form: true
---

## Context

ADR-130 added Solid through the plugin and variant seams and changed nothing about how a remote is
built: rspack, its `ModuleFederationPlugin`, Jest. Solid only needed rspack told something different
about JSX.

Qwik cannot be told. Its unit of code is `component$(…)` and `$(…)`, and the `$` is an instruction to
the **Qwik optimizer**, which splits each boundary into its own lazily loaded chunk at build time.
Source that has not been through the optimizer does not run. The optimizer ships as a Vite plugin
(`@builder.io/qwik/optimizer`), so:

- a Qwik MFE is built by Vite, not rspack, and its tests run in Vitest, not Jest;
- Vite emits no Module Federation container;
- `@seans-mfe-tool/runtime` is plain compiled TypeScript. It never meets the optimizer, so it
  cannot contain a Qwik component, and therefore cannot render one.

A spike proved the path before any of this was written. A Vite-built Qwik module, behind a
hand-written container on one origin, was mounted from a page on another origin. Clicks reached their
handlers, a props update kept local state without a remount, and unmount emptied the element. The
same spike found the traps recorded below.

## Decision

`framework: qwik` is a built-in web lane, added through ADR-036's plugin seam and ADR-093's variant
seam.

### 1. The plugin: `@seans-mfe/framework-qwik`, `qwik-vite`

The plugin is a `BaseFrameworkPlugin` with `targetId: 'web'`, `framework: 'qwik'` and
`bundler: 'vite'`. Its default port is **3301**, so React 3001, Angular 3101, Solid 3201 and Qwik
3301 all run side by side.

- Its build half drives Vite: `npx vite` for development and `npx --no-install vite build` for
  production.
- `checkEnvironment` checks Node and npm only. Vite is a devDependency of the MFE, not a global tool.
- Its Docker strategy is the other web lanes' hardened nginx image.
- `registerCodegen()` registers `qwikVite`.
- `getSharedDependencies()` returns nothing (§4).
- `resolveWebTarget` now defaults an omitted bundler to the built-in variant's bundler for that
  framework. This gives `qwik → vite` and leaves every existing answer unchanged.

### 2. Vite builds it; the generator writes the container

`vite.config.mts` (developer-owned) runs `qwikVite({ csr: true })` with two entries:

- `index.html` is the standalone dev page, at the root as Vite expects.
- `src/remote.tsx` builds to a **fixed** `remote.js`. Its exports are kept with
  `preserveEntrySignatures: 'exports-only'`, and everything it loads is content-hashed.

`public/remoteEntry.js` is generator-owned, because its scope is the manifest name. It is a container
of the ADR-100 shape: `globalThis[scope] = { init, get }`, where `get('./App')` imports `remote.js`
from the container's own URL. Vite copies `public/` verbatim, so the container sits beside
`remote.js`. The shell's `loadRemoteContainer` and the `module-federation` adaptor load it unchanged,
so there is no shell, runtime-loader or control-plane change. In development, a small plugin serves
`src/remote.tsx` as `/remote.js`.

The shared nginx config gains a `location = /remote.js` that serves it uncached like
`remoteEntry.js`. Without it the hashed-asset rule would cache the fixed name for a year. No other
lane emits that name.

Three details are forced by the toolchain, and each was found by running it:

- The config is **`.mts`**. The package stays CommonJS for the BFF's ts-node server. A `.ts` config
  in a CommonJS package is loaded as CommonJS, which gives Vite the optimizer's CJS build, and that
  fails at startup (`sys.dynamicImport(...).then is not a function`).
- **`resolve.preserveSymlinks: true`**. The runtime is CommonJS, and Vite converts CommonJS only
  under `node_modules`. Installed from a `file:` path, it is a symlink whose real path is outside, so
  Rollup read it as ES source and found no exports. Rspack interops either way, which is why no other
  lane needed this.
- **The HTML entry is the root `index.html`.** Vite would copy a `public/index.html` over the page it
  builds from the root one. A variant says so with `rootHtmlEntry`, and the shared spec for
  `public/index.html` is skipped for it. The page is still required for every other variant, because
  an MFE with no HTML entry cannot be served.

### 3. The MFE compiles its own host; the runtime is handed `mount`

`QwikRemoteMFE` is a sibling of the other remote classes over `BaseRemoteMFE`. It is exported only
from `@seans-mfe-tool/runtime/qwik` (ADR-056) and imports no Qwik. It declares
`protected abstract readonly qwik: QwikBindings`, which is one function:
`mount(element, component, props, onError) → { update, unmount }`. ADR-130 injected Solid to keep one
reactive runtime per MFE. Here injection is the only way the code can exist.

The binding is `src/platform/base-mfe/qwik-host.tsx`. It is generator-owned and compiled by the MFE's
own optimizer, and the generated `mfe.ts` passes its `mountQwik`. It:

- renders client-side with `render()`. The shell mounts into elements it owns, so there is nothing
  to resume;
- holds props in a `useStore`, so a re-render of the same component into the same element writes to
  the store. The component's signals do the update and its local state survives, as in the Solid
  lane. A prop the host stops passing is **assigned `undefined`, not deleted**, because a Qwik store
  notifies on a write and not on a delete;
- marks every function in the props `noSerialize`, recursing into plain objects and arrays. The shell
  hands every MFE callbacks (`provideSlot`, ADR-058, and whatever `hostContext` carries, ADR-060).
  Qwik's dev mode rejects a bare function in props ("Value cannot be serialized"), so without this
  every composed Qwik MFE failed to mount in development and in its own tests;
- catches render errors with `useErrorBoundary` and asks the runtime what to show. The runtime
  answers with escaped default markup or an MFE-provided `./ErrorBoundary`, and emits
  `render-fallback-applied` either way (ADR-044, #247);
- imports `@builder.io/qwik/qwikloader.js`, without which no event reaches a handler. The import is
  dynamic because the file has no exports and a static import is tree-shaken away. The loader guards
  itself, so several Qwik remotes on one page install it once.

`qwik-remote-mfe.ts` is in the ADR-056 boundary test's neutral list, and that test's framework
pattern now includes `@builder.io/qwik` and `@qwik.dev/*`.

### 4. Nothing is shared

A Qwik remote is its own container root, and its lazy chunks resolve against its own build. There is
no singleton a host could provide and no second-instance failure to prevent, so each remote bundles
its own core (~19 KB gzipped). The framework tables carry an **empty** entry for Qwik, not an absent
one, because an absent entry falls back to React's.

### 5. Tests run in Vitest, and a variant says so

`CodegenVariant` gains `testRunner?: 'jest' | 'vitest'`. Absent means Jest, as every variant was
before. The Qwik variant says `vitest`:

- The conformance suite (`mfe.test.ts`) is the React lane's with `vi` for `jest`. It mounts every
  capability through `QwikRemoteMFE` into real Qwik under jsdom with `pretendToBeVisual`, because Qwik
  schedules DOM work on `requestAnimationFrame`.
- Feature tests use Qwik's own `createDOM` in the node environment.
- `qwik-host.test.tsx`, which is generator-owned, holds the host to the contract the runtime relies
  on.
- The BFF contributor asks `testRunner` rather than the variant id (ADR-093), and writes its
  connector test with `vi`. Jest lanes' output is byte-identical.

### 6. Qwik is pinned to 1.x

`DEPENDENCY_VERSIONS.qwik.qwik` is `~1.20.5`, with `vite ^7.3.0` and `vitest ^3.2.4`.

- Qwik 2 is `@qwik.dev/core`, a release candidate under a new package name, and it needs Vite 8.
- Qwik 1.x declares Vite `>=5 <8`.
- The generated `engines` field says Node `>=20.19.0`, which Vite 7 needs.

`createMinimalManifest({ framework: 'qwik' })` seeds `@builder.io/qwik`, and `KNOWN_FRAMEWORKS`
includes `qwik`.

## Boundaries

- **`test:generate` has a Qwik lane, in Vitest.** A Qwik MFE's alone tests render each capability
  with Qwik's own `render()` against the same case data as the other lanes (ADR-129). The capture's
  clock is frozen as Vitest spells it: only `Date` is faked, because Qwik schedules rendering on
  timers and animation frames, and the wait polls against `performance.now()`. The BFF's contract
  tests run under Vitest; `npm run test:contract` selects them with `SMT_CONTRACT=1`. A BFF MFE's
  Vitest config pins bare `graphql` to its CommonJS entry: Vite resolves it through the `module`
  field while Mesh's packages `require` it, and two copies fail every contract test ("from another
  module or realm").
- **The BFF stays CommonJS; the tsconfig says `"module": "Preserve"`.** `mesh build` reads the root
  tsconfig and writes ESM artifacts with top-level await when `module` starts "es", which the
  CommonJS server cannot require. `Preserve` (TypeScript 5.4, the lane's floor) describes a
  bundler-owned module format and leaves Mesh on its CommonJS default. The tsconfig is
  developer-owned, so `mfe:validate`'s `bff-mesh-commonjs` rule reports any MFE with a BFF whose
  tsconfig would make Mesh emit ESM, in any lane.
- **No server rendering or resumability.** Qwik's signature feature is resuming server-rendered HTML.
  A composed remote is mounted client-side into a shell-owned element, so the lane renders with
  `csr: true`. Lazy loading per `$` boundary still applies.
- **No host-side Qwik sugar.** A Qwik shell has the neutral LayoutManager (ADR-108). The generated
  `src/slots.tsx` gives a Qwik MFE its `DeclaredSlot`, registered with `useVisibleTask$` on
  `document-ready` so a slot below the fold is still registered.
- **Qwik 2 is out of scope** until §6's conditions change.

## Consequences

**Better.**

- A fourth framework, and the first with a different bundler, added without a framework branch in the
  generator and without a shell, loader or control-plane change. The ADR-100 container shape now
  carries two lanes.
- `testRunner` is the seam a future non-Jest lane uses.
- A scaffolded Qwik MFE installs, validates, typechecks (`check:template-typecheck`), passes its
  generated suite (28 tests, real Qwik), and builds. In Chromium, mounted cross-origin through the
  compiled `dist/runtime` `module-federation` adaptor:
  - it renders;
  - clicks reach their handlers;
  - a host re-render changes props with local state kept;
  - two slots run side by side with independent props;
  - the page reports no errors.

**Worse.**

- A fourth template tree, with `mfe.ts.ejs` and `mfe.test.ts.ejs` derived from the other lanes'.
- Two test runners across the platform.
- A shared nginx location exists for one lane's file name.

**Accepted knowingly.**

- Each Qwik remote downloads its own core.
- The 1.x pin trails the next major on purpose.

## References

- ADR-036 — framework plugins, abstract base with concrete implementations
- ADR-044 — production container hardening, which carries the render-fallback rule
- ADR-056 — the presentation boundary: the polyglot barrel, framework classes behind subpaths
- ADR-058 / ADR-060 — `provideSlot` and `hostContext`, the callbacks every composed MFE receives
- ADR-061 — codegen runs with no plugin loaded; the variant lives beside the built-ins
- ADR-093 — a framework is a variant the generator reads; shared specs ask the variant, not its id
- ADR-097 — one plugin carries a target's build lifecycle and its codegen
- ADR-100 — the hand-written federation container, first used for the WebAssembly build
- ADR-130 — the Solid lane; injection of the MFE's framework into the runtime
