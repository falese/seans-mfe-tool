---
id: 0132
title: >-
  A control-plane state key can make a mounted MFE refetch: the manifest names queries and the
  keys that make them stale, the shell routes the daemon's echo to the MFE, and the runtime re-runs
  the query
status: Accepted
impl:
  stage: phased
  refs: ["#484"]
date: 2026-12-13
deciders: [sean]
area: Runtime / control plane / data freshness
enforcement: code
tags: [runtime, control-plane, query, bff, manifest, codegen, real-time]
relates-to: [53, 54, 55, 56, 57, 70, 72, 80, 82, 83]
supersedes: []
superseded-by: []
implements-pdr: [5]
implemented-by: []
verified-by: []
tracked-by: ["#484"]
summary: >-
  An MFE's manifest may name its BFF queries and, for each one, the control-plane state keys that
  make it stale (`data.queries[].refetchOn`, exact keys or one trailing `*`). Feature code runs a
  named query through `query()`, and the runtime keeps that query's last document and variables.
  The shell's LayoutManager reads the `ACTION_ECHO` that the daemon already broadcasts for every
  `updateControlPlaneState` and passes its `stateKey` down each mounted MFE's channel. The runtime
  then re-runs every named query whose `refetchOn` matches, through the unchanged `doQuery`, and
  notifies that query's listeners. The control plane carries the signal and the BFF carries the
  data. The daemon, registry, composition DSL and the ten capabilities are unchanged.
rationale-summary: >-
  Live data today means polling, and the obvious remedies each take on a cost this avoids.
  Subscriptions on the BFF would make every BFF a stateful connection server and require codegen
  work in every lane. Re-placing a capability on each state change remounts it, because the daemon
  gives every placement a fresh experience id. Carrying data on the control plane would turn the
  composition authority into a data bus. A key that only says "stale" reuses the one socket every
  shell already holds and the query path every MFE already uses. Declaring the dependency in the
  MFE's manifest, not in the fleet's rules, keeps it with the team that owns the query.
long-form: true
---

## Context

An MFE that shows data which changes elsewhere has one option: poll through
`query()` (ADR-053). The pressing case is the Halcyon example
(`examples/halcyon/DESIGN.md`): a simulation advances once a second, and seven
MFEs each show part of its state. Polling there either wastes requests on data
that hasn't changed or shows stale numbers, and it is never in step with the
simulation's tick.

Most of a push path already exists:

- `updateControlPlaneState` sends a `STATE_UPDATE` action carrying a `stateKey`
  (ADR-054, as corrected by ADR-057).
- The daemon's `handleAction` publishes an `ACTION_ECHO` whose payload is that
  action, to every connected shell, before forwarding it to the registry
  (`packages/control-plane/daemon/simple-daemon.js`, step 3).
- Every mounted MFE holds a `DaemonChannel` as `deps.wsClient` (ADR-057).

What's missing is the last step. No shell reads `ACTION_ECHO`: nothing in
`packages/runtime/src` handles it. `DaemonChannel` only sends. And `doQuery`
keeps nothing about the queries it ran (`packages/runtime/src/base-mfe.ts`), so
nothing knows what "refetch" would mean.

Two alternatives were considered and rejected:

- **Re-placing the capability through a composition route.** It looks free,
  but the daemon gives every client-side placement a new `uuidv4()` id. The
  LayoutManager's convergence fast path matches on that id, so every signal
  causes a full teardown and remount.
- **The capability's own `refresh`.** It is still a stub
  (`BaseRemoteMFE.doRefresh`, *"TODO: fetch updated data and re-render"*), and
  it works on a whole capability, not on a query. Refreshing a whole station
  because one domain changed is the over-fetch this ADR exists to avoid.

## Decision

**A state key can mark a named query stale. The MFE declares which keys do
that; the shell delivers the key; the runtime re-runs the query.**

### 1. The manifest names queries and what makes them stale

`DataConfigSchema` gains an optional `queries` list:

```yaml
data:
  sources: [...]
  queries:
    - name: shieldStatus
      refetchOn: [halcyon.dirty.shields, halcyon.alert.*]
    - name: contacts
      refetchOn: [halcyon.dirty.contacts]
```

- `name` is unique within the manifest.
- `refetchOn` entries use the state-key grammar the composition DSL validates
  `when` against. A single trailing `*` matches any suffix; no other wildcards
  are allowed.
- The query document stays in feature code. The manifest names the dependency,
  not the GraphQL.

This makes state keys appear in a manifest for the first time.
`control-plane-state.ts` deliberately kept `stateKey` free-form and deferred a
manifest-declared key registry. That remains deferred: `refetchOn` *reads*
keys; it does not declare which ones exist. Checking `refetchOn` against keys
the fleet actually sends is left to a later, fleet-level check
(`compose:validate`), and is not required here.

### 2. Named queries are remembered; `doQuery` is not changed

A query input may carry `name`. When it names a declared query, the runtime
keeps the last `{ document, variables }` it ran under that name, and
`onQueryResult(name, listener)` subscribes to its results. An undeclared name
is a typed `ValidationError`. A query with no `name` behaves exactly as it
does today. `doQuery`, and every lane's override of it, is untouched: a refetch
is just another call to it.

### 3. The channel carries signals down

`DaemonChannel` gains a receiving half: `onStateKey(listener)`, with the host
calling `deliver(stateKey, stateData)`. The channel is the port MFEs already
hold (ADR-057). No new handle method, global or second socket is added.

### 4. The LayoutManager routes the daemon's echo to mounted MFEs

On an `ACTION_ECHO` whose payload has `actionType: 'STATE_UPDATE'` and a
`stateKey`, the LayoutManager delivers that key to the channel of every mounted
slot, nested children included. Only the MFE decides whether the key matters to
it. Routing does no matching, so the shell needs no knowledge of any manifest.

### 5. The runtime re-runs matching queries, with coalescing

When a key arrives, every remembered named query whose `refetchOn` matches is
re-run through `doQuery`, and its listeners are notified:

- **At most one in flight per query.** A key arriving mid-fetch marks the query
  for exactly one more run, so a burst of ticks costs two fetches, not N.
- **Failure is local.** A failed refetch runs the query's normal error path and
  leaves the last good result in place.
- **Telemetry.** Each refetch emits `query-refetch`, with the key and the
  query name, in the ADR-081 event shape.

### 6. Each framework gets thin sugar, generated

Each lane's generated data layer gets one binding over §2, typed by the
declared names, in the pattern ADR-072 uses for slots:

| Lane | Binding |
|---|---|
| React | `useMfeQuery(name, document, variables)` |
| Angular | A service method returning an `Observable` |
| Solid | A resource |
| Rust | `on_query_result` |

These are generated, so they appear in generator-owned files only.

## Boundaries

- **Who sends keys is not decided here.** Any MFE can, through
  `updateControlPlaneState`. A non-MFE service, such as Halcyon's simulation,
  connecting to the daemon as a client follows from ADR-054's protocol and is
  that fleet's choice.
- **No rules-level `refetch`.** A composition route saying "on this key,
  everyone refetch" would be useful for station-wide events. It needs registry
  and DSL changes, and it is left to a later decision.
- **No scoping by session.** The daemon broadcasts every echo to every shell.
  For staleness signals that's correct, since the data changed for everyone.
  Scoping placements per session, which multiplayer seats need, is a separate
  problem.
- **Not a data channel.** `stateData` travels with the key for the MFE's own
  use (for example, which contact changed). A design that puts domain values
  in it to skip the fetch has rebuilt the data bus this ADR rejects.
- **Not a high-frequency transport.** Each key goes through the shared,
  development-grade daemon. It suits signals at around 1 Hz per domain;
  per-frame updates belong in client-side interpolation.

## Consequences

**Better.**

- Live data without polling.
- An MFE fetches only what a signal says has changed, in step with whoever
  sends the signal.
- The control plane stays a signalling layer, and the BFF stays the only
  route for data.
- Every lane gains it through the runtime and generated sugar, not through
  feature code.

**Worse.**

- `DaemonChannel` becomes two-way, and the LayoutManager takes on a second job:
  routing as well as mounting.
- Every shell now acts on `ACTION_ECHO`, so the daemon's global broadcast,
  harmless today, becomes load: every key reaches every MFE on every connected
  shell, and each MFE checks it against its own list.
- A typo in `refetchOn` fails silently until the fleet-level check exists.

**Migration (ADR-082).** The change is additive. An MFE with no
`data.queries` regenerates unchanged, and its runtime behaviour is unchanged,
because an echo matches nothing. No developer-owned code depends on the old
behaviour, so no `PLATFORM_MIGRATIONS` entry is needed. The runtime barrel
gains exports, which `check:template-typecheck` covers, and `docs/api` must be
regenerated.

## References

- ADR-053 — `query()` and `doQuery`, which a refetch calls unchanged.
- ADR-054 — the control-plane message protocol that carries `ACTION_ECHO`.
- ADR-055 — the LayoutManager, which gains the routing in §4.
- ADR-056 — the presentation boundary; no new imperative handle method is
  added.
- ADR-057 — the per-slot daemon channel, which gains its receiving half.
- ADR-070 — the experience-scoped supergraph, where data shared across MFEs
  would be designed.
- ADR-072 — the slot sugar typed by the manifest, the pattern §6 follows.
- ADR-080 — the ten capabilities, which stay unchanged.
- ADR-082 — the migration registry; this additive change needs no entry.
- ADR-083 — the composition DSL whose key grammar `refetchOn` reuses.
- PDR-005 — composition at runtime.
- #484 — tracks the implementation.
