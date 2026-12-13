# Halcyon Station: game design (draft)

> **Status:** draft for review. Nothing is built yet. The working name is
> *Halcyon Station*, and it can change. Two architecture decisions go with this
> document and are proposed but not yet accepted:
> [ADR-132](./architecture-decisions/ADR-132-authoritative-rust-station-simulation.md)
> (who owns the state of the simulation) and
> [ADR-133](./architecture-decisions/ADR-133-live-state-through-bff-subscriptions.md)
> (how live state reaches the MFEs).

## 1. Pitch

You run a deep-space station in real time, with a pause button. You don't place
walls. You make trade-offs between systems that depend on each other. Power
feeds the scrubbers, the scrubbers keep CO₂ down, CO₂ affects crew performance,
crew performance sets the repair rate, and repairs keep the power on. Every
crisis is a chain, and the game is about seeing the chain early and cutting it
in the right place.

### Pillars

1. **Coupling over count.** A system earns its place only if it changes at
   least two others. Twelve systems that each stand alone would be a dashboard;
   six that depend on each other make a game.
2. **Read the station, then act.** Every screen answers *"what's about to go
   wrong?"* Forecasts matter more than raw readings (§8).
3. **Crises escalate; they don't end the game.** Losing a module hurts, and you
   can recover from it. The game ends only when the station can no longer
   support its crew.
4. **The platform is part of the fiction.** Each station system is its own
   micro-frontend, possibly in a different framework. When a module is lost,
   the console re-composes in front of you through the control plane (§9).

## 2. Time model: real time with pause

| Setting | Value |
|---|---|
| Simulation step | Fixed. **1 tick = 1 game minute** |
| Speeds | Pause · 1× (1 tick/s) · 2× · 4× · 8× |
| Game day at 1× | 24 real minutes |
| Commands | Queued, then applied at the next tick boundary, never mid-tick |
| Updates to the UI | At most 4 per second. At 8× the ticks are coalesced into one delta |

Pausing stops the simulation clock, not the UI: while paused you can still
issue commands, plan work orders and run forecasts. Some events trigger an
auto-pause (hull breach, crew death, contract deadline), and you can configure
which.

## 3. Core loops

- **Minute to minute (handling incidents):** an alert fires, you trace its
  cause across systems, and you act: shed load, reassign crew, seal a section.
- **Hour to hour (balancing the economy):** juggle maintenance backlog, parts
  stock, crew fatigue and power headroom. Accept or decline docking and trade
  contracts.
- **Session to session (growing the station):** build modules, research
  upgrades, take on harder contracts. A higher-tier station brings
  higher-stakes incidents.

## 4. Systems

Systems come in three tiers. Tier 1 is the vertical slice (M0). Each system is
defined by its state, its inputs and outputs, the levers the player holds, and
how it fails.

### Tier 1: survival (M0)

| System | State | Consumes | Produces | Player levers | Failure modes |
|---|---|---|---|---|---|
| **Power** | Generators (solar, reactor), batteries, buses, per-consumer priority | Fuel, sunlight (orbital day/night), maintenance | kW to every consumer, heat | Priority tiers, load shedding, rerouting between buses, reactor throttle | Brownout (low-priority consumers drop), bus fault, reactor SCRAM |
| **Atmosphere** | Per-module O₂, CO₂, pressure, trace contaminants | Power, water (electrolysis), scrubber filters | Breathable air, waste heat | Scrubber duty cycle, cross-module venting, sealing bulkheads | CO₂ build-up (crew performance falls, then crew fall unconscious), depressurization |
| **Thermal** | Per-module temperature, coolant loops, radiators | Power (pumps), radiator area | Heat rejection | Loop routing, radiator deploy angle, which heat sources to shed | Overheating, which drags down electronics and crew |
| **Crew** | Each crew member's needs (rest, food, morale, health), skills, shift, assignment | O₂, food, water, living space | Work-hours by skill | Shift roster, assignments, rest orders | Fatigue, which raises the error rate and slows repairs; injury; quitting at contract end |

### Tier 2: operations (M1–M2)

| System | Key coupling |
|---|---|
| **Maintenance and parts** | Every component wears with use. Wear raises the chance of failure. A repair needs crew hours with a skill plus parts. Parts arrive through Logistics or Fabrication. **The backlog of work orders is the main lever the player holds over the whole station** |
| **Hull and structure** | Module integrity, micrometeoroid damage, breaches. A breach drains Atmosphere and isolates modules |
| **Water and life cycle** | Recycling loop of potable, grey and waste water. Feeds Atmosphere (O₂ by electrolysis) and Food. Recycler efficiency falls with wear |
| **Food (hydroponics)** | Needs water, power for grow lights, and CO₂ (so it helps Atmosphere a little). Harvests lag days behind decisions |
| **Medical** | Treats injury and illness. Outbreaks spread through shared modules, which makes quarantine a structural decision |
| **Docking and traffic** | Berth scheduling, approach windows, fuel and crew rotation. The source of most revenue and of risk (contaminated or damaged ships) |
| **Logistics and cargo** | Stock levels, resupply orders and their lead times, storage capacity per module |

### Tier 3: growth (M3)

| System | Key coupling |
|---|---|
| **Economy and contracts** | Credits from docking fees, trade and research grants. Contracts have deadlines and penalties. Payroll is a fixed drain |
| **Research** | A tech tree that unlocks efficiency gains, new modules and automation. It costs crew time and power |
| **Construction** | New modules need parts, power and EVA crew time. Each one adds capacity and also adds surface area for meteoroids to hit |
| **Fabrication** | Turns raw stock into parts, competing with Power for kW |

## 5. How the systems depend on each other

```mermaid
graph LR
  Power -->|kW| Atmosphere
  Power -->|kW| Thermal
  Power -->|kW| Food
  Power -->|kW| Fabrication
  Power -->|heat| Thermal
  Thermal -->|temperature| Crew
  Thermal -->|temperature| Power
  Water -->|electrolysis| Atmosphere
  Water --> Food
  Atmosphere -->|O₂/CO₂| Crew
  Food --> Crew
  Crew -->|work-hours| Maintenance
  Maintenance -->|repairs| Power
  Maintenance -->|repairs| Atmosphere
  Maintenance -->|repairs| Hull
  Logistics -->|parts| Maintenance
  Fabrication -->|parts| Maintenance
  Hull -->|breach| Atmosphere
  Docking -->|credits| Economy
  Docking -->|cargo| Logistics
  Economy -->|payroll| Crew
  Economy -->|orders| Logistics
```

There are two design rules for this graph:

- **Conservation.** Energy, mass (O₂, CO₂, water, food) and heat are conserved
  quantities. The simulation core checks they balance on every tick (ADR-132
  §4). If the balance is off, that's a bug, not a design choice.
- **Delay is where the depth comes from.** Most edges carry a lag: CO₂ climbs
  over hours, harvests take days, parts take a resupply cycle. The player is
  always acting on forecasts, never on the present.

## 6. The director and incidents

A director inside the simulation manages tension. It tracks a stress score,
derived from resource margins, backlog and recent incidents, and it draws from
an incident deck weighted by station tier and current stress. Quiet periods
make bigger incidents more likely, and a cascading crisis suppresses new ones.

Incidents seed a failure into one system and let the coupling do the rest.
Examples:

- *Micrometeoroid swarm:* hull damage across several modules, then breaches,
  then the bulkhead decisions.
- *Reactor coolant leak:* thermal runaway, with SCRAM as the fallback, which
  means brownout and then CO₂ rising.
- *Contaminated freighter:* a medical outbreak, then quarantine, then fewer
  crew-hours and a growing backlog.
- *Supply delay:* parts run out, and a deferred repair turns into a failure.

Everything random is seeded, so the same seed with the same command log
reproduces the run exactly. That is what makes replays, bug reports and
scenario authoring possible.

## 7. Win, lose and progress

- **Lose:** life support for the remaining crew fails for longer than a grace
  period, or the station has been insolvent for N days.
- **Scenarios:** authored starting states with goals, such as *"survive 10
  days with a failing reactor"* or *"reach 6 berths by day 30"*.
- **Sandbox:** endless play with director difficulty settings.
- **Saves:** a save is a snapshot plus its seed. A replay is a snapshot, the
  seed and the command log.

## 8. Forecasts: the reason for wasm

ADR-132 §5 says the same Rust core compiles to wasm32 and runs **in the
browser, as a forecast only**. Example: in the Power MFE, *"if I shed
hydroponics for 6 hours, what does the station look like?"* runs the core
forward from the latest snapshot with the planned commands and draws the
result as a ghost line on the charts. The server stays the only authority. A
forecast is never sent back to it.

This is what makes the Rust lane worth having here. Without it, forecasts
would need a second simulation written in TypeScript that would drift from the
real one.

## 9. Decomposition into MFEs

| MFE | Framework | Simulation domains | Notable capabilities and slots |
|---|---|---|---|
| `halcyon-bridge` | React | All (summary view) | Slot provider: `main`, `alerts`, `timebar`, `module.{id}` (keyed). `StationMap`, `TimeControls`, `AlertRail` |
| `halcyon-power` | **Rust/wasm** (ADR-100) | Power, Thermal | `PowerGrid`, `LoadShedding`, `Forecast`. Runs the simulation core in the browser for forecasts |
| `halcyon-life-support` | Angular | Atmosphere, Water, Food | `AtmosphereBoard`, `RecyclerLoop`, `Hydroponics` |
| `halcyon-crew` | React | Crew, Medical | `Roster`, `ShiftPlanner`, `CrewCard` (keyed) |
| `halcyon-engineering` | Angular | Maintenance, Fabrication | `WorkOrders`, `PartsStock`, `ComponentHealth` |
| `halcyon-structure` | Solid (ADR-130) | Hull, Construction | `HullIntegrity`, `ModuleBuilder`, `BulkheadControl` |
| `halcyon-traffic` | React | Docking, Logistics | `BerthSchedule`, `ApproachBoard`, `Manifests` |
| `halcyon-ledger` | Solid | Economy, Research | `Contracts`, `Finances`, `TechTree` |
| `halcyon-incident` | React | The director | `EmergencyBoard`. **Only ever placed by the composition rules** |

That's four web frameworks plus Rust/wasm in one console, all composed by the
same rules. That mix is the platform claim this fleet exists to make.

### The composition responds to the game

The rules in `control-plane.yaml` (ADR-083) already trigger on state keys.
Using them for gameplay needs no new code in the platform:

```yaml
routes:
  - when: halcyon.alert.breach            # the bridge sends this state key on a breach event
    place:
      - capability: EmergencyBoard
        into: halcyon-bridge/main
      - capability: BulkheadControl
        into: halcyon-bridge/alerts
  - when: halcyon.module.{id}.lost
    place:
      - capability: SalvagePanel
        into: halcyon-bridge/module.{id}
```

The bridge MFE turns significant simulation events into
`updateControlPlaneState` calls (ADR-054, ADR-101 §3). The simulation service
never writes to the control plane itself. That keeps composition owned by the
shell, behind the same write rules as any other state change (ADR-124).

## 10. Backend topology

```text
 browser                                             server
 ┌───────────────── shell ─────────────────┐
 │ bridge · power(wasm) · crew · …         │ query / mutation / subscription
 │   each MFE → its own BFF (ADR-012) ─────┼──────────► BFF (GraphQL Mesh)
 └─────────────────────────────────────────┘                   │ OpenAPI per domain
                                                               │ + SSE stream (ADR-133)
                                                         ┌─────▼──────────────┐
                                                         │ station-sim (Rust) │
                                                         │ core::step()       │
                                                         │ director · saves   │
                                                         └────────────────────┘
```

- **`station-sim`:** a native Rust service. It owns the clock, the command
  queue, the director, and saves (SQLite). It exposes a REST API per domain
  described in OpenAPI (`/api/power`, `/api/crew`, …), so each BFF is
  generated exactly as Meridian's are, plus one ordered stream of deltas
  (ADR-133).
- **No messy legacy backends.** Meridian models inconsistent systems on
  purpose (PDR-007). Halcyon tests a different property: real-time, coupled,
  authoritative state. It has one clean source.

## 11. Testing

- **Core:** tests that the conserved quantities balance (energy, mass and
  heat, every tick); golden replays (seed plus command log produces a known
  snapshot hash); property tests on each system's response to its levers.
- **MFEs:** the existing gates — `test:generate` from captured journeys
  (ADR-129), `check:rust-wasm` for the power MFE, and Playwright end to end
  through the shell.
- **Balance:** a headless "auto-pilot" runs scripted policies across seeds and
  reports survival rate and time to first crisis. That's how difficulty gets
  tuned.

## 12. Milestones

| Milestone | Scope | Exit criterion |
|---|---|---|
| **M0: vertical slice** | Core with Power, Atmosphere, Thermal, Crew; `station-sim`; bridge, power, life-support; **live updates by polling** (ADR-133's interim) | A breach-free day in which an induced reactor fault cascades to CO₂, and it can be fixed by shedding load |
| **M1: live and coupled** | BFF subscriptions (ADR-133); Maintenance, Hull; engineering, structure; the director; saves | An incident cascades across three MFEs with under 250 ms from tick to screen |
| **M2: game-driven composition** | Traffic, Logistics, Economy; incident MFE; the routes in §9 | A breach re-composes the console with no platform code changed |
| **M3: depth** | Research, Construction, Fabrication; scenarios; forecasts in the browser through wasm | Three playable scenarios; the power forecast matches the server within tolerance |

## 13. Open questions

1. **How selection is shared across MFEs.** Clicking a module on the station
   map should focus it in every MFE. Options: a control-plane state key per
   selection (works today, and goes through the daemon), or URL path state
   (ADR-125's pattern). The leaning is URL path state, since selection is view
   state, not composition.
2. **Single-player only?** ADR-132 makes multiplayer (co-op crew roles) cheap
   later, because the server is already authoritative. Is it in scope at all?
3. **Visual style.** A 2D schematic station map (cheap, readable), or reuse
   the Three.js approach of `meridian-docking-simulation`?
4. **Is this worth a PDR?** "A game fleet as a stress test of the platform"
   may deserve its own product decision beside PDR-007.
5. **Generated or hand-written `station-sim`?** It is domain logic, so it is
   hand-written (ADR-132 §7). Its HTTP layer could later come from a Rust API
   plugin (ADR-063).
