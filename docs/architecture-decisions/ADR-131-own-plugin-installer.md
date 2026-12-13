---
id: 0131
title: >-
  The CLI installs its own plugins with the user's npm and ships no bundled copy of npm —
  @oclif/plugin-plugins is replaced by four small plugins commands over the same data-dir file
status: Implemented
date: 2026-12-13
deciders: [sean]
area: CLI / plugins / supply chain
enforcement: code
tags: [plugins, oclif, security, dependencies, supply-chain]
relates-to: [15, 21, 22, 36, 121]
supersedes: []
superseded-by: []
implements-pdr: [4]
implemented-by:
  - src/plugins/user-plugins.ts
  - src/commands/plugins/index.ts
  - src/commands/plugins/install.ts
  - src/commands/plugins/link.ts
  - src/commands/plugins/uninstall.ts
  - src/oclif/schema-derivation.ts
verified-by:
  - src/plugins/__tests__/user-plugins.test.ts
  - src/commands/__tests__/plugin-config.test.ts
  - src/oclif/__tests__/schema-derivation.test.ts
tracked-by: []
summary: >-
  `seans-mfe-tool plugins`, `plugins:install`, `plugins:link` and `plugins:uninstall` are the CLI's
  own commands. They run the user's npm in the CLI's oclif data directory and keep
  `<dataDir>/package.json` — the file oclif core already reads at startup to load user plugins — in
  exactly the format @oclif/plugin-plugins wrote, so plugins installed before this keep loading.
  @oclif/plugin-plugins is gone from the dependency tree, and with it the copy of npm it bundled,
  which carried every advisory against npm's own dependencies. The production audit goes from 23
  advisories (2 high) to none. The commands stay out of the MCP catalog: installing a plugin runs
  its npm scripts on the operator's machine.
rationale-summary: >-
  The advisories were against npm itself (a bundled `tar` 7.x), and every npm release, the latest
  included, still depends on an affected `tar` — so no upgrade could clear them and `overrides`
  cannot reach a bundled dependency. Dropping runtime plugin installs would have cleared the audit
  too, but it reverses the plugin-first ecosystem PDR-004 and ADR-022 set out. Allowlisting the
  advisories would have kept the vulnerable code shipped. The feature itself needs very little:
  an npm call and one JSON file whose format oclif core defines.
long-form: true
---

## Context

On 2026-12-13 the `quality` job's *Dependency advisories* step started failing on every branch,
`main` included: `npm audit --omit=dev --audit-level=high` reported 23 advisories, 2 of them high.
The high findings were a batch of `tar` advisories, affecting every release below 8.0.0, against
`node_modules/npm/node_modules/tar` — the copy of npm that `@oclif/plugin-plugins` bundles to run
`plugins install`.

That step already carried a comment explaining that its moderates were "glob and minimatch inside
the copy of npm that @oclif/plugin-plugins bundles", and that they would clear "when npm ships fixed
dependencies, or if the CLI stops bundling a plugin installer". The first was not going to happen in
time: the newest npm (12.2.3) still depends on `tar ^7.5.22`, inside the affected range. A bundled
dependency is part of the published tarball, so `overrides` cannot replace it.

ADR-015 had enabled the plugin architecture through `@oclif/plugin-plugins`, and ADR-022 and PDR-004
rely on users being able to add plugins to an installed CLI. So removing the feature was not a fix.

## Decision

The CLI owns its plugin installer. It ships no copy of npm; it runs the user's.

### 1. Same file, same format

User plugins live in `<dataDir>/package.json` (`this.config.dataDir`), and oclif core's
`PluginLoader.loadUserPlugins` loads them from there. That file is the contract, and it is kept
exactly:

- `dependencies`: what npm installed under `<dataDir>/node_modules`;
- `oclif.plugins`: `{ type: 'user', name, tag }` for a registry install, `{ type: 'link', name, root }`
  for a local directory. A bare string entry, which plugin-plugins also accepted, still reads as a
  user plugin at `latest`.

Nothing is registered with oclif. A plugin installed by `@oclif/plugin-plugins` before this change
is listed, loaded and uninstallable afterwards.

### 2. Four commands

| Command | What it does |
|---|---|
| `plugins` | List installed and linked plugins with their versions |
| `plugins:install <pkg>[@tag]` (alias `plugins:add`) | `npm install --omit=dev` in the data dir, then check the package is an oclif plugin |
| `plugins:link <dir>` | Record a link entry; nothing is copied or installed |
| `plugins:uninstall <name\|dir>` (aliases `plugins:remove`, `plugins:unlink`) | `npm uninstall` for an installed plugin; drop the entry either way |

A bare name resolves to `@seans-mfe/plugin-<name>` when the registry has that package, as
plugin-plugins did.

### 3. Refusals are typed

- A path, URL or git spec given to `install` is a `ValidationError` that points at `plugins:link`.
  Only registry names and a version, range or dist-tag are accepted, and they are passed to npm as
  an argv array. On Windows, where npm is a `.cmd` that Node runs through a shell, every argument
  has already passed that check.
- A package with no `oclif` section in its `package.json` is uninstalled again and reported as a
  `ValidationError`, so the data dir is not left holding something oclif cannot load.
- Installing or linking a plugin the CLI already ships is a `BusinessError`.
- An npm failure is a `SystemError` that carries npm's stderr.

### 4. Not an MCP tool

The four commands are in `CATALOG_EXCLUDED`. Installing runs a package's install scripts on the
operator's machine, and linking makes the CLI load code from an arbitrary directory on every run.
An MCP caller is an agent acting on text it has read (ADR-121), so neither belongs in its catalog.
This keeps their earlier position: `@oclif/plugin-plugins`' commands were already outside the
catalog as third-party.

## Boundaries

- **Not reimplemented:** `plugins:update`, `plugins:inspect`, `plugins:reset`, JIT plugins and
  installing from a git URL. Reinstall to update; link a local checkout instead of installing from
  git. Each can be added when someone needs it.
- **`plugins:link` does not install the plugin's own dependencies.** plugin-plugins did, with a
  deprecation warning saying it would stop. Install and build in the plugin's directory first.
- **It does not sandbox a plugin.** A plugin runs with the CLI's full privileges, as it did before.
  This decision removes a supply-chain exposure in the installer, not in what gets installed.
- **The MCP plugin source is unchanged.** `src/mcp/sources/plugin.ts` reads `<dataDir>/config.json`,
  a file neither installer has written, so installed plugins' schemas have never reached MCP. That is
  a separate question, because exposing them to agents is a policy change.

## Consequences

- `npm audit --omit=dev` reports no advisories. The rest of the fix is a scoped override, which
  moves `@oclif/core`'s `minimatch` to `^11.0.8`. `@oclif/core` calls only `minimatch(name, pattern)`,
  which v11 keeps.
- About 2,000 lockfile lines, and the 155 packages under them, leave the production tree.
- The CLI now owns roughly 300 lines that oclif maintained before, so changes to how oclif core reads
  user plugins become ours to follow. The loader reads one documented file, and the test that runs the
  built CLI against a temporary data dir is what would notice a change.
- Users need npm on their PATH to install a plugin. Anyone who installed the CLI from npm has it.

## References

- ADR-015 — moving to oclif; it enabled plugin installs through @oclif/plugin-plugins, which this replaces.
- ADR-022 — plugin-first architecture: daemon and coder as oclif plugins. The installer is why that is possible after install.
- ADR-021 — the @seans-mfe/* and @falese/* namespaces; the bare-name expansion uses the first.
- ADR-036 — framework plugins; its error message tells users to `plugins:install` a missing one.
- ADR-121 — MCP tool calls are untrusted input; the reason the installer is not an MCP tool.
- PDR-004 — the plugin-first ecosystem this keeps working.
