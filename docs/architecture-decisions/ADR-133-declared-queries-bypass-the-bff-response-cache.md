---
id: 0133
title: >-
  A query declared in data.queries skips the BFF's response cache: the runtime marks each fetch
  of a declared query with an X-SMT-Query header, and the generated BFF does not cache a request
  that carries it
status: Implemented
date: 2026-12-13
deciders: [sean]
area: Runtime / BFF / data freshness
enforcement: code
tags: [runtime, bff, query, cache, codegen, real-time]
relates-to: [12, 27, 52, 53, 82, 106, 132]
supersedes: []
superseded-by: []
implements-pdr: [5]
implemented-by:
  - packages/runtime/src/base-mfe.ts
  - packages/codegen/src/render-model.ts
  - packages/plugin-bff/templates/meshrc.yaml.ejs
verified-by:
  - packages/runtime/src/__tests__/base-mfe-refetch.test.ts
  - packages/codegen/src/__tests__/mesh-plugins-transforms.test.ts
tracked-by: ["#484"]
summary: >-
  When the runtime's default `doQuery` fetches a query named in the manifest's `data.queries`,
  it sends `X-SMT-Query: <name>`. When the manifest declares any queries, the generated
  `.meshrc.yaml` gives the `responseCache` plugin an `if:` expression that turns the cache off
  for a request carrying that header. The same expression keeps ADR-052's `x-bff-mode` bypass,
  and reads headers both as a WHATWG `Headers` and as the plain object that the BFF's
  mesh-context plugin puts on the context. Undeclared queries are cached as before.
rationale-summary: >-
  ADR-132 re-runs a declared query because its data changed. Every generated BFF caches
  responses for five minutes by default, so the refetch got the cached answer back and the
  screen stayed stale while the refetch looked as if it had worked. Halcyon showed this: the
  clock stayed at T+00:00 while the simulation played to tick 183. Turning the cache off
  per MFE works, but it also stops caching that MFE's other reads, and every team with a
  declared query would have to find this out the hard way. The manifest already says which
  queries are live, and the runtime already knows when it is running one. A header carries
  that to the BFF without the BFF needing to know query names.
long-form: true
---

## Context

ADR-132 lets a control-plane state key re-run a named query: the manifest
declares `data.queries[].refetchOn`, the shell routes the daemon's echo to the
MFE, and `BaseMFE` calls `doQuery` again. It says what makes a query stale. It
says nothing about the BFF answering it.

Every generated BFF loads `@graphql-mesh/plugin-response-cache` with a
five-minute TTL unless the manifest sets `performance.caching.enabled: false`
(`DEFAULT_MESH_PLUGINS.responseCache` in `packages/codegen/src/catalog.ts`).
The cache key is built from the operation and its variables, and a refetch
sends the same document with the same variables. So the cache answers it.

The first fleet to use ADR-132 found this in a browser, not in a gate.
Halcyon's four stations refetched hundreds of times during one engagement,
and every refetch came back with the result from before the fight started.
The screen showed T+00:00 and PAUSED while the simulation played to tick 183
and the ship was lost. Unit tests, `check:mfe-consistency`,
`check:mfe-drift` and `compose:validate` all passed, because none of them
runs a BFF with its cache on. Halcyon worked around it by disabling the cache
in every station's manifest (`performance.caching.enabled: false`).

There is also an earlier bypass for the same cache, from ADR-052:

```yaml
if: "context.headers?.get?.('x-bff-mode') == null"
```

`mesh-context.js` replaces `context.headers` with a plain object, so
`context.headers.get` is undefined, the expression is always true, and the
cache stays on. So the bypass for live/mock overrides that ADR-052 asks for
does not appear to take effect. This ADR's expression replaces it and reads
headers in both shapes.

## Decision

### 1. The runtime marks a declared query

`BaseMFE.doQuery`, the default every TypeScript lane inherits, sends
`X-SMT-Query: <name>` when `context.inputs.name` is a string. `query()` has
already rejected a name that is not declared (ADR-132 §2), so the header only
ever names a declared query. That covers both the first fetch from feature
code and every refetch, since both go through `doQuery`.

The header is set before `context.headers`, so an explicit caller header with
the same name wins, just as `X-Request-ID` does (ADR-106 §3).

### 2. The BFF does not cache a marked request

When a manifest declares any `data.queries`, codegen builds the
`responseCache` plugin's `if:` expression from a list of bypass headers:
`x-smt-query`, plus `x-bff-mode` when the mock switch is on. A request
carrying any of them is not read from the cache and not written to it. With
no declared queries and no mock switch, `.meshrc.yaml` is unchanged.

The expression reads `context.headers` as a WHATWG `Headers` (`.get`) or as a
plain object (`[name]`), whichever it is when the plugin evaluates it.

### 3. Nothing else changes

Undeclared queries are cached exactly as before. The TTL and the opt-out
(`performance.caching.enabled: false`) are unchanged. The BFF does not learn
query names: the header's presence is all it reads.

## Boundaries

- **The TypeScript runtime only.** Swift's `MFEBase.doQuery` and the Rust
  lane's do not send the header yet. They get named queries when their lanes
  get ADR-132's helpers (#484) and should add the header then.
- **An overridden `doQuery`** that does not call `super.doQuery` sends no
  header, so its declared queries are cached as before. No generated template
  overrides it.
- **Not a cache invalidation scheme.** A refetch reads live data, but it does
  not evict the cached entry for the same document fetched without the
  header. Nothing sends that document without the header except an
  undeclared query, which this ADR leaves cached on purpose.

## Consequences

- A refetch triggered by a state key returns current data whatever the
  MFE's cache settings are. Halcyon's stations return to the default cache
  settings.
- Generated `.meshrc.yaml` changes only for MFEs that declare queries or
  enable the mock switch. `npm run check:mfe-drift` regenerates them. For the
  mock switch, this makes ADR-052's bypass take effect, which also changes how
  existing mock-switch BFFs behave.
- No migration (ADR-082). The header is sent by the runtime and read by
  generator-owned `.meshrc.yaml`. No developer-owned file has to change.
- The header is one more name that the BFF's CORS policy must allow. The
  generated `cors()` reflects requested headers, so nothing changes there.

## References

- ADR-012 — the per-MFE GraphQL Mesh BFF.
- ADR-027 — the mesh plugins, `responseCache` among them.
- ADR-052 — the mock switch, whose cache bypass this expression keeps.
- ADR-053 — the default `doQuery` and its URL resolution.
- ADR-082 — the migration registry; no entry is needed.
- ADR-106 — request headers in `doQuery` (`X-Request-ID`).
- ADR-132 — the refetch this makes effective.
- #484 — tracks the lanes still to join.
