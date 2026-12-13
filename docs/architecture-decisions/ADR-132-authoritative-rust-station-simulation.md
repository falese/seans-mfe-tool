---
id: 0132
title: >-
  A simulation fleet's state is owned by one deterministic Rust core run as an authoritative
  service; MFEs render snapshots and send commands, and run the core only to forecast
status: Proposed
date: 2026-12-13
deciders: [sean]
area: Examples / simulation / state ownership
enforcement: convention
tags: [examples, simulation, rust, wasm, state, determinism, halcyon]
relates-to: [12, 54, 63, 83, 99, 100, 101, 130]
supersedes: []
superseded-by: []
implements-pdr: [2, 5]
implemented-by: []
verified-by: []
tracked-by: []
summary: >-
  Halcyon Station (docs/halcyon-station-design.md) simulates a station whose systems depend on each
  other, and that state lives in exactly one place: a pure, deterministic Rust library
  (`station-core`) advanced on a fixed tick by a native service (`station-sim`). The service owns
  the clock, the command queue, the director and saves, and exposes a REST API per domain described
  in OpenAPI, so every MFE's BFF is generated as it is today. MFEs never simulate. They render
  snapshots and send typed commands, which are applied at the next tick boundary. The same crate
  compiles to wasm32 so an MFE can run forecasts in the browser, and a forecast is never
  authoritative.
rationale-summary: >-
  A game made of independently deployed MFEs breaks the moment two of them advance their own copy
  of the station: coupling (power feeds scrubbers, scrubbers feed crew) needs one ordered step
  function, so ownership has to sit outside any MFE. Putting that function in a pure Rust library,
  rather than in a TypeScript service, buys the one thing a second language earns here: the
  identical code runs on the server as the authority and in the browser as a forecast through the
  existing wasm lane (ADR-100), instead of a hand-maintained TypeScript twin that drifts.
long-form: true
---

## Context

The Meridian fleet composes six MFEs over static seeded APIs. Nothing changes
unless a person edits a row, and no domain affects another. A management game
needs the opposite:

- **Coupling.** Power output sets scrubber duty. Scrubber duty sets CO₂. CO₂
  sets crew performance. Crew performance sets the repair rate. Each of those
  systems is a different MFE, possibly in a different framework.
- **A shared clock with pause and speed.** Every system has to advance by the
  same tick, in the same order, and stop together.
- **Reproducibility.** Bugs in a coupled simulation can't be diagnosed without
  replaying the exact run.

No ADR says where the state of a time-advancing domain lives in a fleet. The
platform's existing answer for data, a BFF per MFE over shared APIs (ADR-012),
assumes the APIs hold the state. That holds here too, but only if one of
those APIs *is* the simulation. If each MFE simulated its own system and
exchanged results, the order of evaluation would depend on network timing,
and the coupling would turn into a race.

The Rust lane today emits **MFEs**: a library crate natively and a Module
Federation remote in the browser (ADR-099, ADR-100). It does not emit
services. A Rust simulation is therefore partly new ground.

## Decision

**The state of the station is advanced only by `station-core::step`, run by
`station-sim`. No MFE holds or advances authoritative state.**

### 1. `station-core` is a pure library

```rust
pub fn step(state: &StationState, commands: &[Command], rng: &mut SimRng)
    -> (StationState, Vec<SimEvent>);
```

No I/O, no clock, no threads, no global state. Systems run in a fixed,
documented order within each tick. Every input the core needs is in `state`,
`commands` and the seeded RNG.

### 2. `station-sim` is the only host that advances it

A native Rust service owns:

- the clock: tick rate, pause, and speed in steps of 1×, 2×, 4× and 8×;
- the command queue;
- the director (the incident deck and the stress score);
- saves: a snapshot plus the seed, kept in SQLite.

It is hand-written domain code, not generated (§7).

### 3. Commands apply at tick boundaries and are typed

Players act by sending a `Command`, for example `ShedLoad { consumer,
priority }` or `Assign { crew, task }`, through the MFE's BFF as a GraphQL
mutation. `station-sim` validates the command, stamps it with the tick at
which it will apply, queues it, and returns that tick. A command never takes
effect partway through a tick. Rejections use the same typed error taxonomy
the platform uses everywhere else (validation or business).

### 4. Determinism and conservation are properties of the core

- A fixed timestep (1 tick = 1 game minute) and a seeded RNG.
- Conserved quantities (energy, O₂, CO₂, water, food, heat) are fixed-point
  integers, never floating point, so that a run replays bit-for-bit across
  native and wasm32.
- A balance check runs after every tick in debug and test builds, and a
  balance that doesn't hold fails the build.
- The same snapshot, seed and command log always produce the same snapshot
  hash. That is the golden-replay test.

### 5. The same crate runs in the browser, only to forecast

`station-core` compiles to wasm32. An MFE built through the Rust lane
(ADR-100), the power MFE first, may load the latest snapshot into it and
step it forward with *planned* commands to draw a forecast. A forecast is
never sent back to the server and never shown as current state. Because of §4,
a forecast and the server's later reality agree exactly, until the director or
the player does something the forecast didn't include.

### 6. Reads go through a REST API per domain, so BFFs are generated unchanged

`station-sim` exposes `/api/<domain>` resources (power, atmosphere, crew, …),
described in OpenAPI, from the latest snapshot. Each MFE's BFF draws on them
as a manifest source (ADR-012), with no change to codegen. Live delivery of
changes is ADR-133's subject, not this one's.

### 7. Where generation stops

The step function, the director and the command semantics are domain logic.
They are written by hand, the same way developer-owned feature files are.
Everything around them is generated as it is for any other fleet: the MFEs,
the BFFs, the shell's composition (ADR-083). If a Rust API-generation plugin
exists later (ADR-063), the HTTP layer of `station-sim` can move into it. The
core does not.

## Boundaries

- **Not a platform-wide rule.** This governs fleets that simulate a domain
  advancing in time. Ordinary CRUD fleets keep the state in their APIs as they
  do today.
- **Not a multiplayer design.** An authoritative server makes multiplayer
  possible later, but this ADR decides nothing about sessions, identity or
  conflicting commands from several players.
- **No change to the Rust lane's codegen.** `station-core` is an ordinary
  crate that the power MFE depends on as a developer-owned dependency. Whether
  the Rust target should learn to declare such dependencies is a later
  question.
- **The control plane is not a source of game state.** The bridge MFE turns
  simulation events into composition state keys (ADR-054, ADR-083), but the
  daemon never holds or relays simulation data.

## Consequences

**Better.**

- Coupling is correct by construction.
- Pausing is one flag.
- Every bug report can carry a replay.
- Forecasts come at no extra cost and can't drift from the real simulation.
- MFEs stay thin views, so every framework lane can host one.

**Worse.**

- A second runtime language and toolchain on the server, for a fleet whose
  other services are Node.
- Fixed-point arithmetic is harder to write than floating point.
- `station-sim` is a hand-written service in a repository whose thesis is
  "generate, don't hand-write" (PDR-001).

**The trade-off accepted.** The hand-written surface is limited to domain
logic, which no generator can write anyway. The extra toolchain pays for
itself through §5: forecasts in the browser through the existing wasm lane are
the feature that justifies a Rust core, and that same feature shows off a
platform capability no other example uses.

## References

- ADR-012 — each MFE's BFF is GraphQL Mesh over manifest-declared sources;
  `station-sim` is such a source.
- ADR-054 — the control-plane message protocol the bridge uses to turn events
  into state keys.
- ADR-063 — a later Rust API plugin could own the service's HTTP layer.
- ADR-083 — composition rules triggered by those state keys.
- ADR-099 — the Rust target emits an MFE crate, not a service.
- ADR-100 — the wasm build that hosts forecasts in the browser.
- ADR-101 — the Rust lane's `updateControlPlaneState`, used by any Rust MFE
  that turns events into state keys.
- ADR-130 — the Solid lane, one of the four web frameworks in the fleet.
- ADR-133 — how live state reaches the MFEs.
- PDR-002 — one platform contract across languages; the core is the same code
  in both of its homes.
- PDR-005 — composition at runtime, which the game drives through state keys.
