# Halcyon: capital ship bridge simulator (design draft)

> **Status:** draft for review. Nothing is built. *Halcyon* is the working
> name of the ship and of the fleet (`halcyon-*`). This is an example app built
> on the platform, so the game itself needs no ADR or PDR. It depends on one
> platform addition, which does have one:
> [ADR-132](../../docs/architecture-decisions/ADR-132-manifest-declared-refetch-on-control-plane-state.md),
> refetching a query when a control-plane state key changes (§8).
>
> **Original setting.** The genre is the bridge-crew starship sim. The
> universe, ship classes, factions, names and interface style are all our own.
> We don't borrow any franchise's names, insignia or look, including its
> panel style.

## 1. Pitch

You command a capital ship from its bridge. Each bridge station (helm,
tactical, engineering, science, comms, operations) is its own micro-frontend,
crewed either by a person or by an **AI officer** running on coder. You give
orders in plain language ("Helm, put us behind that moon"; "Tactical, target
their engines, not the bridge"). The officers turn your orders into commands,
report back in character, and sometimes push back. A model plays the **game
master** too, building encounters, and it voices every captain you hail.

### Pillars

1. **Command, not control.** The captain decides; the stations execute. You
   *can* drive any console yourself, but the game rewards delegating well.
2. **One power budget, five demands.** Shields, weapons, engines, sensors and
   life support all draw on the same reactor. Every tactical choice is also an
   engineering choice.
3. **The model brings the story; the simulation keeps the rules.** Officers,
   adversaries and encounters are model-driven. Physics, damage and resources
   are not. A model never moves a number directly; it proposes, and the
   simulation decides (§5).
4. **The bridge is the composition.** Which stations you see, who holds them,
   and what appears in an emergency are all decided by control-plane state
   keys (§7).

## 2. Bridge stations, one micro-frontend each

| MFE | Framework | Station | What it shows (2D) | Commands it issues |
|---|---|---|---|---|
| `halcyon-bridge` | React | **Captain** | Top-down tactical plot (the "viewscreen"), alert status, crew board, order line, captain's log. Slot provider: `main`, `plot`, `alerts`, `station.{role}` (keyed) | Alert level, orders in plain language, station assignments |
| `halcyon-helm` | Solid | **Helm** | Star map, course plot, speed and FTL charge | Set course, speed, evasive pattern, plot jump |
| `halcyon-tactical` | React | **Tactical** | Contacts, shield facings, weapon arcs and heat | Target, fire, shield facing, arm torpedoes |
| `halcyon-engineering` | **Rust/wasm** | **Engineering** | Power distribution, reactor, deck plan with damage, forecast | Reroute power, overload, dispatch repair teams |
| `halcyon-science` | Angular | **Science** | Scan results, anomaly analysis, sensor modes | Scan, focus sensors, analyze |
| `halcyon-comms` | React | **Comms** | Hails, channels, conversation transcript | Hail, respond, broadcast, jam |
| `halcyon-ops` | Angular | **Operations** | Crew by deck, casualties, stores (fuel, munitions, parts), shuttles | Assign teams, seal decks, launch shuttle |

That's three web frameworks plus Rust/wasm on one bridge, all composed by the
same rules.

## 3. Ship systems

| System | State | Coupling |
|---|---|---|
| **Reactor and power** | Output, heat, fuel, power allocated to each system | The budget everything else draws on. Overloading gives more output, more heat and more risk of damage |
| **Propulsion** | Sublight thrust, heading, FTL charge | Engines need power. FTL charge is slow and cancelled by damage |
| **Shields** | Four facings (fore, aft, port, starboard), strength, recharge | Recharge costs power. Facing is a tactical choice |
| **Weapons** | Beam banks (heat), torpedoes (ammunition), arcs | Firing builds heat. Beam damage scales with power |
| **Sensors** | Range, resolution, active or passive | Active scans reveal more and reveal *you* |
| **Hull and decks** | Integrity per section; fire and breaches by deck | Damage takes systems offline, injures crew and vents decks |
| **Crew** | Count per deck and department, casualties, fatigue | Damage-control teams repair systems, and their speed depends on crew |
| **Life support** | Atmosphere per deck | Power draw that's easy to forget, until a deck runs out of air |
| **Stores** | Fuel, munitions, spare parts | Limits how long a mission can last, and refilled at stations and with allies |

The central loop is: **power** → shields, weapons and engines → **damage** →
repair teams draw on **crew** and **parts** → systems come back → **power**
headroom returns.

## 4. Time

Real time with pause. **One tick is one second of ship time.** Combat is
measured in seconds, not the minutes a station game would use. Speeds are
pause, 1×, 2× and 4×. Commands from people and from AI officers alike apply at
the next tick boundary. Nothing polls: after each tick the simulation signals
which domains changed, and only the queries that show them refetch (§8).

## 5. The model layer: coder on the ship

`plugin-coder` already provides two things this needs:

- a **prompt adaptor**: a system prompt, a context assembler and a Zod output
  schema;
- an **oracle**, which decides on the model's typed answer before anything
  acts on it.

The game is four adaptors, and the simulation is their oracle.

| Adaptor | Input (assembled context) | Output (the Zod schema) | Oracle |
|---|---|---|---|
| **`officer`** (one persona per station) | Snapshot of the ship from the station's view, standing orders, the captain's latest order | `{ commands: Command[], report: string, concern?: string }` | The simulation validates each command against role, power and range. An invalid command comes back to the officer as feedback |
| **`game-master`** | Mission arc, ship state, recent events, tension score | `Encounter { contacts, objectives, triggers, beats }` | Spawns must be within budget for the tier, positions legal, and objectives reachable |
| **`npc-captain`** | That ship's persona and faction, the conversation so far, the tactical situation | `{ reply: string, stance: hostile/wary/neutral/friendly, intent?: surrender/flee/trade/attack }` | A change of stance moves that NPC's behaviour tree. The model never fires a weapon itself |
| **`log`** | The tick range's events | A captain's log entry, written as prose | None: it's narrative only |

Rules that make this playable:

- **Never on the tick path.** Model calls are asynchronous. The ship keeps
  flying while an officer "thinks", and the bridge shows a waiting state for
  that officer.
- **Candidates, not authority.** Every model output passes through the oracle
  first. A rejected command produces an in-character "Captain, I can't, we
  don't have the power."
- **Replays still work.** Model outputs are logged as the commands they
  became, so a replay never calls the model.
- **Two transports, two costs.** Coder's local transport (open-weight) runs
  the chatty parts, like officer reports and NPC dialogue. The API transport
  handles the game master, where quality matters most. Each session has a
  token budget, and when it runs out, officers fall back to rule-based
  behaviour trees.
- **Content guardrails** are part of each adaptor's system prompt, and every
  model output is run through a filter before it's shown.

## 6. Identity, seats and multiplayer

Built for identity from day one, though single-player comes first.

- **Seats.** The simulation keeps a seat table, mapping each role to either a
  user ID or `ai:<persona>`. In single-player you are the captain, and AI
  officers hold every other seat. A person joining takes a seat over from an
  officer, and the officer stands down.
- **Sign-in.** The shell gets a bearer token from an identity provider (a
  development OIDC issuer at first) with a `roles` claim. Generated BFFs
  already read the token's `sub` as `unverifiedUserId`, but don't verify the
  signature (ADR-123). So the **simulation verifies the token** on every
  command. It is the authority, so the check belongs there.
- **Gating.** Each station's command capabilities carry an `AuthorizeAccess`
  lifecycle hook, which checks the caller's seat. That's the platform's
  existing `authorizeAccess` capability; nothing new is needed.
- **Composition per seat.** When a player is seated, their shell receives
  `halcyon.seat.{role}`, which places that station in `main` and the tactical
  plot beside it (§7).

## 7. Control-plane state is the bridge's shared state

Everything a player at one station must see change at another goes through
control-plane state keys, using `updateControlPlaneState` and the existing
composition rules:

| State key | Who sends it | What composition does |
|---|---|---|
| `halcyon.seat.{role}` | The shell, on sign-in or reassignment | Places that station's console in `main` |
| `halcyon.target.{contactId}` | Tactical, or the captain | Highlights the contact on the plot; science focuses its scan panel on it |
| `halcyon.alert.{level}` | The captain | At `battle`, places weapons and shield panels beside every console. At `abandon`, places the evacuation board |
| `halcyon.hail.{contactId}` | Comms | Places the conversation panel over the plot |
| `halcyon.deck.{deck}.breach` | The bridge, translating a simulation event | Places damage control into ops and engineering |
| `halcyon.dirty.{domain}` | `halcyon-sim`, after each tick, one key for each domain that changed | Nothing: no composition rule matches it. MFEs whose queries list it in `refetchOn` refetch (§8) |

```yaml
routes:
  - when: halcyon.seat.helm
    place:
      - capability: HelmConsole
        into: halcyon-bridge/main
      - capability: TacticalPlot
        into: halcyon-bridge/plot
  - when: halcyon.alert.battle
    place:
      - capability: ShieldFacings
        into: halcyon-bridge/alerts
  - when: halcyon.hail.{id}
    place:
      - capability: Conversation
        into: halcyon-bridge/plot
        props: { contact: '{id}' }
```

Simulation data itself (positions, power, damage) is not control-plane state.
It reaches each MFE through its own BFF (§8). The control plane carries
*what's on screen, who holds it, and what just changed*, never the numbers.

## 8. Backend

```text
 browser                                              server
 ┌──────────────── shell (signed in) ────────────────┐
 │ bridge · helm · tactical · engineering(wasm) · …  │  refetch, mutations
 │ each MFE → its own BFF ───────────────────────────┼────────► BFF (GraphQL Mesh)
 └───────────────────▲───────────────────────────────┘                 │ REST + OpenAPI
                     │ ACTION_ECHO halcyon.dirty.{domain}              │
               ┌─────┴─────┐       STATE_UPDATE after each tick ┌──────▼──────────┐
               │  daemon   │◄───────────────────────────────────┤ halcyon-sim     │ Rust: physics,
               └───────────┘                                    │ (authoritative) │ seats, token check,
                                                                └──────▲──────────┘ oracle for models
                                                                       │ typed candidates
                                                                ┌──────┴──────────┐
                                                                │ halcyon-mind    │ Node: plugin-coder
                                                                │ officers · GM · │ adaptors, budget
                                                                │ NPCs · log      │
                                                                └─────────────────┘
```

- **`halcyon-sim` (Rust).** Owns the tick, the seat table, the rule-based
  behaviour trees for NPC ships, and validation of every command, whether it
  comes from a person or a model. It serves a REST API per domain described in
  OpenAPI, so each BFF is generated the normal way. The same crate compiles to
  wasm for the engineering console's forecast ("if I overload the reactor for
  30 seconds…").
- **`halcyon-mind` (Node).** Runs the four coder adaptors. It watches the
  simulation's event feed, decides when an officer or the game master should
  think, and posts the results to the simulation as candidates.
- **Live updates by refetch (ADR-132).** After each tick, `halcyon-sim` sends
  one `halcyon.dirty.{domain}` state key per domain that changed, as a daemon
  client. The daemon already broadcasts each one to every shell as an
  `ACTION_ECHO`. The shell passes the key down each mounted MFE's channel, and
  the runtime re-runs every named query whose `refetchOn` matches. Each MFE
  declares its own dependencies:

  ```yaml
  # halcyon-tactical/mfe-manifest.yaml
  data:
    queries:
      - name: contacts
        refetchOn: [halcyon.dirty.contacts]
      - name: shieldStatus
        refetchOn: [halcyon.dirty.shields, halcyon.alert.*]
  ```

  So the control plane carries the signal and the BFF carries the data. A
  quiet tick, with nothing changed, costs nothing; a burst at 4× collapses to
  two fetches per query. The 2D views interpolate between snapshots.

## 9. 2D presentation

- **Tactical plot:** top-down, with range rings, contacts with heading
  vectors, shield-facing arcs and weapon arcs. Canvas, interpolating between
  tick snapshots at 60 fps.
- **Star map:** sector nodes, jump lanes and FTL charge.
- **Deck plan:** a side view of the ship's decks, with fires, breaches, crew
  dots and repair teams moving between sections.
- **Style:** our own, a dark instrument panel with a single accent colour for
  each department. It should be readable first and look good second.

## 10. Milestones

| Milestone | Scope | Exit criterion |
|---|---|---|
| **M0: one ship, one fight** | `halcyon-sim` with power, propulsion, shields, weapons and hull; bridge, helm, tactical, engineering; one scripted encounter; you hold every seat; ADR-132's refetch path in the runtime | Win or lose a fight against one scripted ship, where the power you allocate decides it |
| **M1: AI officers** | `halcyon-mind` with the `officer` adaptor; orders in plain language; officers in unheld seats; captain's log | Command the whole fight in plain language, without touching any station's console |
| **M2: a living galaxy** | `game-master` and `npc-captain`; science, comms, ops; deck damage and crew | A generated encounter that can be solved by talking instead of fighting |
| **M3: a human crew** | Sign-in, seat claims, per-seat composition, `AuthorizeAccess` gating; two people on one bridge | Two signed-in players at different stations, each composed differently, with officers filling the rest |

**M0 status: built.** The exit criterion holds in a browser.
`e2e/engagement.js` plays the fight through the stations: with Battle stations
power the ship wins, and with engineering left alone she is lost. Engineering
is React for M0. The Rust/wasm build is M1 work, once the Rust lane can follow
named queries (#484). Two findings from building M0:

- The BFF's default response cache defeats ADR-132, because a refetch gets the
  cached answer back. The stations opt out with `performance.caching`. The
  platform-level fix is an open decision.
- A Solid component runs inside the MFE's `render` capability, where `query`
  is refused (INVALID_STATE). The helm's helper retries until render ends. The
  Solid lane helper in #484 has to do the same.

## 11. Open questions

1. **Model budget.** Which transport for which adaptor, and the token ceiling
   for each session. The officers are the high-volume caller.
2. **Identity provider.** A development OIDC issuer to begin with. Which
   production identity provider should M3 target?
3. **Does an officer act without asking?** Should officers act on standing
   orders on their own (e.g. tactical returns fire), or always wait for an
   order from the captain? This could be a setting per officer.
4. **Voice orders.** Speech is the natural fit for giving orders, but is it in
   scope?
