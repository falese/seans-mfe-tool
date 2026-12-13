---
id: 0130
title: >-
  Solid is a third built-in web framework — Solid 1.9 on rspack, compiled by babel-preset-solid,
  mounted by a SolidRemoteMFE that imports no Solid of its own
status: Implemented
date: 2026-12-13
deciders: [sean]
area: Codegen / framework / polyglot
enforcement: code
tags: [codegen, framework, plugin, runtime, solid, module-federation]
relates-to: [34, 36, 44, 50, 56, 61, 67, 93, 97]
supersedes: []
superseded-by: []
implements-pdr: [2]
implemented-by:
  - packages/framework-solid/src/plugin.ts
  - packages/codegen/src/variants/solid-rspack.ts
  - packages/codegen/templates/base-mfe-solid/mfe.ts.ejs
  - packages/codegen/templates/base-mfe-solid/rspack.config.js.ejs
  - packages/codegen/src/dependencies.ts
  - packages/codegen/src/validate.ts
  - packages/runtime/src/solid-remote-mfe.ts
  - packages/runtime/src/solid.ts
  - packages/dsl/src/parser.ts
  - src/framework/loader.ts
verified-by:
  - packages/runtime/src/__tests__/solid-remote-mfe.test.ts
  - packages/runtime/src/__tests__/boundary.test.ts
  - packages/codegen/src/__tests__/solid-variant.test.ts
  - src/framework/__tests__/solid-rspack-plugin.test.ts
  - src/commands/__tests__/remote-init-solid.test.ts
  - check:template-typecheck
tracked-by: []
summary: >-
  `framework: solid` selects a third built-in web lane. `@seans-mfe/framework-solid` (`solid-rspack`,
  port 3201) is a BaseFrameworkPlugin whose build half is rspack, as React's is; its codegen half is
  the `solid-rspack` variant — `.tsx` components compiled by babel-preset-solid in rspack and in
  Jest, a root tsconfig with `jsxImportSource: solid-js`, and solid-js shared as a singleton with
  its `/web` and `/store` subpaths. The runtime side is `SolidRemoteMFE`, a sibling of `RemoteMFE`
  and `AngularRemoteMFE` behind the `./solid` subpath, which mounts with `render()` under an
  `ErrorBoundary` and reconciles a re-render's props into a store instead of remounting. It imports
  no Solid: the generated `mfe.ts` injects the MFE's own.
rationale-summary: >-
  ADR-036 and ADR-093 promised that a framework is a plugin plus a template variant, not a branch;
  this is the first framework added since, and it goes in that way. The choices inside the lane are
  forced by Solid rather than taste — JSX that is a compiler transform needs Solid's compiler, a
  subpath is its own federation share key, and a second Solid instance fails silently where a
  second React fails loudly. Solid 2.0 is npm `latest` but its compiler preset is not, so the lane
  is pinned to 1.9 until the two agree.
long-form: true
---

## Context

ADR-036 made a framework a plugin package; ADR-093 made its codegen a variant the generator reads
rather than a branch it contains; ADR-097 put the two in one object. All three were exercised by
React and Angular, which predate them, and by a test-only `preact` variant. No framework had yet
been added *through* them. Solid is that test, and the request was for MFEs built in Solid.

Solid looks like React from a distance — JSX, function components, `.tsx` — and differs in the
ways that matter to a generator:

- **Its JSX is a compiler transform, not a runtime call.** `babel-preset-solid` turns JSX into DOM
  templates plus fine-grained effects. SWC's React transform (what the React lane's
  `rspack.config.js` uses) and ts-jest both emit `createElement` calls that nothing provides.
- **A component runs once.** Props are reactive getters; re-running the component on every render
  throws away the signals it created.
- **Subpaths are separate modules.** `solid-js/web` and `solid-js/store` are their own share keys
  in Module Federation, not covered by sharing `solid-js`.
- **Two instances fail silently.** Two Reacts throw "Invalid hook call". Two Solids render, and a
  signal from one is simply never tracked by the other.

The last one was found, not predicted: the first fresh scaffold logged *"You appear to have multiple
instances of Solid"* under Jest, because the runtime reaches an MFE as a `file:` dependency, npm
symlinks it, and `import('solid-js')` from inside the runtime resolved through the symlink to the
repository's copy of Solid rather than the MFE's.

## Decision

`framework: solid` is a built-in web lane, added the way ADR-036 says a framework is added.

### 1. The plugin: `@seans-mfe/framework-solid`, `solid-rspack`

A `BaseFrameworkPlugin` with `targetId: 'web'`, `framework: 'solid'`, `bundler: 'rspack'`, default
port **3201** (React 3001, Angular 3101 — all three run side by side). Its build half — dev server,
production build, Docker strategy — matches `ReactRspackPlugin`, because the lanes differ in what
rspack is told to do with JSX, not in how the CLI drives rspack. `registerCodegen()` registers
`solidRspack`. `getSharedDependencies()` reads the same table the generated config is rendered from
(`frameworkSharedSingletons`), so the two cannot disagree. `loadFrameworkPlugin('solid')` resolves
it as a built-in.

### 2. The variant lives beside the other built-ins

`solidRspack` is in `packages/codegen/src/variants/` and `BUILTIN_VARIANTS`, with templates in
`packages/codegen/templates/base-mfe-solid/` — the same place as React's and Angular's, for the
reason ADR-097 kept those there: the generator must produce a correct MFE with no plugin loaded
(ADR-061), and the drift and consistency gates run that way. `deriveBuiltinVariant` now looks a
built-in up by framework name in `BUILTIN_VARIANTS` instead of comparing against `'angular'`, so
it selects Solid without a branch.

### 3. Solid's compiler builds it, in rspack and in Jest

The generated `rspack.config.js` compiles `.ts`/`.tsx` with `babel-loader` and
`babel-preset-solid` + `@babel/preset-typescript`. babel-loader is pinned to ^10, the first major
that declares `@rspack/core` as a peer with webpack optional. Jest uses `babel-jest` with the same
presets and `testEnvironmentOptions.customExportConditions: ['browser', 'development']` — under the
default `node` condition `solid-js/web` resolves to the SSR build. The variant owns its root
tsconfig (`jsx: preserve`, `jsxImportSource: solid-js`): the BFF's generic one says `react-jsx`.

### 4. solid-js is pinned to 1.9

`DEPENDENCY_VERSIONS.solid.solidJs` is `~1.9.9`. Solid 2.0 is npm `latest`, but
`babel-preset-solid@2` is still a release candidate and the stable preset declares
`solid-js ^1.9.16` as its peer. Compiler and runtime have to agree on the reactive model, so the
lane moves to 2.x when its preset does.

### 5. solid-js and its subpaths are shared singletons, each with a version

Federation `shared` carries `solid-js`, `solid-js/web` and `solid-js/store`, all `singleton`,
`eager`, at the catalog version. A subpath entry also states
`version: require('solid-js/package.json').version`: federation reads a shared module's version
from its nearest package.json, and `solid-js/web/package.json` has none, so without it the share
cannot be version-matched and rspack warns on every build. `validateMfeConsistency` treats a subpath
key as declared by its package and holds it to the platform version.

### 6. `SolidRemoteMFE` reconciles props, and is given its Solid

A sibling of `RemoteMFE` and `AngularRemoteMFE` over `BaseRemoteMFE` (ADR-034's reasoning
unchanged), exported only from `@seans-mfe-tool/runtime/solid` (the ADR-056 presentation
boundary: the barrel stays polyglot). It mounts with `render()` under Solid's `ErrorBoundary`, falling back to an MFE-provided
`./ErrorBoundary` expose or the default fallback markup, with `render-fallback-applied` telemetry
either way (ADR-044, #247). A re-render of the same component into the same element reconciles the
new props into the mount's store; anything else disposes and remounts.

It imports no Solid. It declares `protected abstract readonly solid: SolidBindings`, and the
generated, generator-owned `mfe.ts` supplies the MFE's own `createComponent`, `ErrorBoundary`,
`render`, `createStore` and `reconcile`. One reactive runtime per MFE then holds by construction,
however the runtime package was installed. `solid-remote-mfe.ts` is in the ADR-056 boundary test's
neutral list, so an import creeping back fails a test.

### 7. A Solid manifest is seeded with Solid

`createMinimalManifest({ framework: 'solid' })` seeds `solid-js`, not React and MUI.
`KNOWN_FRAMEWORKS` includes `solid`.

## Boundaries

- **Not every lane-specific tool has a Solid half yet.** `test:generate`'s jsdom "alone" lane is
  React and Angular only and says so for Solid (ADR-129); a Solid MFE still gets its journey spec.
  `decompose:*` targets React monoliths. No `examples/**` fleet MFE is Solid, so
  `check:mfe-drift` and `check:mfe-consistency` see no Solid MFE; the template-typecheck gate's
  `solid` lane is what scaffolds, installs and typechecks one.
- **No Solid host-side sugar package.** React has `@seans-mfe/framework-react/runtime`
  (`useControlPlaneState`, `DeclaredSlot`); a Solid shell has the neutral LayoutManager, which is
  the only mounter anyway (ADR-108). The generated `src/slots.tsx` gives a Solid MFE its
  `DeclaredSlot`. It reads `id` once at mount, because a Solid component body runs once.
- **Injection is Solid's.** The React lane has the same `file:`-symlink exposure in principle. It is
  not changed here; React fails loudly when it happens, and changing generated React code is a
  migration in its own right (ADR-082).
- **Solid 2.x is out of scope** until §4's condition holds.

## Consequences

**Better.** A third framework, added through the plugin seam without a framework branch in the
generator. The tables that made "framework singleton" mean "React" — `resolveClientDependencies`,
the federation share map, the validator's version pins, the render model's `'react' | 'angular'`
cast — are now keyed by framework, with React's and Angular's output byte-identical (the drift gate
holds that). A scaffolded Solid MFE installs, validates, typechecks, passes its generated tests,
builds with no warnings, and mounts through `handles.imperative` in Chromium, where a host re-render
changes its props without remounting it or losing local state.

**Worse.** A third template tree to keep in step: `base-mfe-solid/mfe.ts.ejs` and `mfe.test.ts.ejs`
were derived from React's and will drift from them unless someone edits all three, which is the
cost ADR-093's "templates come from the variant's directory" accepts. The generated `mfe.ts` carries
five Solid imports and a field a React `mfe.ts` does not. A Babel toolchain (core, two presets,
loader, babel-jest) joins the catalog for one lane.

**Accepted knowingly.** The 1.9 pin trails npm `latest` by a major on purpose.

## References

- ADR-034 — pluggable bundler and framework via codegen variants; the sibling-not-subclass runtime class reasoning
- ADR-036 — framework plugins, abstract base with concrete implementations
- ADR-044 — production container hardening for generated MFEs, which carries the render-fallback rule
- ADR-050 — dependency versions come from the catalog
- ADR-056 — MFE presentation boundary; the polyglot runtime barrel, framework abstracts behind subpaths
- ADR-061 — dsl and codegen as packages; the framework variant is injected, so codegen runs with no plugin loaded
- ADR-067 — the slot contract's three-layer split
- ADR-093 — a framework is a variant the generator reads, not a branch it contains
- ADR-097 — one plugin carries a target's build lifecycle and its codegen
