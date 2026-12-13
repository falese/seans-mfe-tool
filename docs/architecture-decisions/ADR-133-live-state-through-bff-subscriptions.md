---
id: 0133
title: >-
  Live domain state reaches an MFE as a manifest-declared GraphQL subscription on its own BFF,
  not through the control-plane channel; polling through query() is the sanctioned interim
status: Proposed
date: 2026-12-13
deciders: [sean]
area: BFF / delivery / subscriptions
enforcement: code
tags: [bff, graphql, subscriptions, real-time, codegen, halcyon]
relates-to: [12, 53, 54, 57, 70, 80, 82, 132]
supersedes: []
superseded-by: []
implements-pdr: [5]
implemented-by: []
verified-by: []
tracked-by: []
summary: >-
  A manifest may declare subscriptions on its BFF. The generated BFF then serves them over
  graphql-ws, fed by an ordered stream of deltas from the upstream source (Server-Sent Events from
  `station-sim` in the first case). The generated data layer for each framework gains a typed
  subscribe helper. The ten platform capabilities are unchanged: subscribing is data access inside
  the feature code, not a lifecycle capability. Domain data never travels over the control-plane
  channel. Until this ships, a fleet polls with `query()` at a declared interval, and Halcyon's
  first milestone does exactly that.
rationale-summary: >-
  The control plane's per-slot channel (ADR-057) already pushes to every MFE, so it is the tempting
  shortcut. But it carries composition, the daemon is dev-grade and in-memory, and routing a
  simulation's deltas through it would make the composition authority a data bus for every domain.
  The BFF is where an MFE's data already comes from (ADR-012), so live data belongs there too.
  Adding an eleventh capability, `subscribe`, would ripple through five lanes and ADR-080's single
  definition for one transport concern, whereas a generated helper reaches each lane through files
  the generator already owns.
long-form: true
---

## Context

Halcyon Station (ADR-132) advances its state once a second at 1× speed and up
to eight ticks a second at 8×. Every MFE on screen has to reflect the new
state within a fraction of a second. Today an MFE can only *ask*:

- `query()` (ADR-053, ADR-070) is one request and one response.
- The generated BFF templates expose queries and mutations. Nothing in
  `packages/codegen/templates/**` or `packages/codegen/src/**` mentions
  subscriptions.
- graphql-ws exists in the runtime, but only as the transport for the
  control-plane channel (`packages/runtime/src/daemon-channel.ts`, ADR-057).

So any fleet with live data today has to poll. At a 4 Hz refresh, nine MFEs
add up to 36 requests a second through nine BFFs, each re-fetching whole
resources to catch changes that are mostly small. It works for a demo and
wastes resources everywhere else, and it is the wrong default for a platform
that claims real-time composition (PDR-005).

## Decision

**Live data is a subscription on the MFE's own BFF, declared in its manifest
and generated like everything else in the BFF.**

### 1. The manifest declares it

The data section of the BFF in an MFE's manifest gains a `subscriptions`
list. Each entry names a subscription field, the upstream stream that feeds
it, and the shape of what it emits:

```yaml
data:
  sources:
    - name: StationSim
      handler: { openapi: { source: ./specs/station-sim.yaml } }
      stream: { sse: /api/stream }          # new: an ordered stream of deltas
  subscriptions:
    - name: powerDeltas
      from: StationSim
      filter: { domain: power }
```

The schema stays in `packages/dsl/src/schema.ts`, so the JSON Schema, the
field reference and validation all follow from that one source.

### 2. The BFF serves it over graphql-ws

Codegen emits a graphql-ws endpoint beside the existing HTTP endpoint, in
**generator-owned** files only. The BFF subscribes once to each upstream
stream and fans it out to its clients, so the upstream sees one connection per
BFF, not one per browser tab.

### 3. Deltas are ordered and can be resynchronized

Every message carries the tick it describes and a sequence number. A client
that sees a gap in the sequence, or that has just connected, fetches a full
snapshot through `query()` and resumes the stream from that snapshot's
sequence. The upstream coalesces ticks so it emits at most a configured rate
(4 Hz by default). At 8× speed, one message covers two ticks.

### 4. The ten capabilities don't change

Subscribing isn't added to the platform's capability set (ADR-080). The
generated data layer for each framework (the React provider, the Angular
service, the Solid resource, the Rust lane's BFF client) gains a typed
`subscribe(name, onDelta)` helper. Feature code calls it the way it calls
generated queries today. `health()` reports the stream's connection as one
more transport check.

### 5. The control-plane channel never carries domain data

The per-slot daemon channel (ADR-057) carries composition: state keys, slot
placement and lifecycle. An MFE may *translate* a domain event into a state
key (ADR-054), as Halcyon's bridge does for a breach. The data itself always
travels through the MFE's BFF.

### 6. The interim is polling, declared rather than improvised

Until §1–§3 ship, an MFE polls through `query()` at an interval written in its
feature code, at 2 Hz or less. Halcyon's milestone M0 runs this way, which
also gives a baseline to measure §2 against.

## Boundaries

- **No upstream-agnostic streaming promise.** The first upstream handler is
  Server-Sent Events. Kafka, WebSocket upstreams and change-data-capture are
  later handlers on the same `stream` key.
- **No cross-MFE data sharing.** Two MFEs that both show power each subscribe
  through their own BFF. ADR-070's experience-scoped supergraph is where
  sharing across MFEs would be designed, not here.
- **Migration (ADR-082).** The change is additive and lands in
  generator-owned files: an MFE that declares no subscriptions regenerates
  byte-for-byte unchanged. No developer-owned code uses the old behaviour, so
  no `PLATFORM_MIGRATIONS` entry is needed. If implementation finds otherwise,
  the entry ships in the same change.

## Consequences

**Better.**

- Any fleet with live data gets push delivery from a manifest line.
- The BFF stays the single route for an MFE's data.
- The control plane keeps one job.
- Halcyon gets the latency target in its M1 milestone (under 250 ms from tick
  to screen).

**Worse.**

- BFFs become stateful, long-lived connection servers, which affects scaling,
  container health checks and the hardening work in ADR-044.
- Every framework's data layer gains a helper that the drift gates and
  `check:template-typecheck` must cover.
- GraphQL Mesh's support for subscriptions over an SSE upstream has to be
  proven before codegen commits to it.

**The trade-off accepted.** Polling stays possible and documented, so nothing
gets worse for fleets that don't opt in. The cost of statefulness falls only
on BFFs that declare subscriptions.

## References

- ADR-012 — the BFF is GraphQL Mesh configured from the manifest; this adds a
  subscription surface to it.
- ADR-053 — `query()` is the existing data path, and the resync in §3 uses it.
- ADR-054 — the control-plane message protocol, used to translate domain
  events into state keys.
- ADR-057 — the per-slot daemon channel, which this deliberately does not
  reuse for data.
- ADR-070 — the experience-scoped supergraph, where data sharing across MFEs
  would live.
- ADR-080 — the ten capabilities are defined once, and this leaves them
  unchanged.
- ADR-082 — platform breaking changes in developer-owned code are reported as migrations;
  this additive change needs no entry.
- ADR-132 — the authoritative simulation whose deltas are the first stream.
- PDR-005 — composition at runtime.
