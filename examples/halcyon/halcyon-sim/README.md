# halcyon-sim

The authoritative simulation of the frigate *Halcyon* (see `../DESIGN.md`).
Stations read their slice of the ship and issue orders over HTTP
(`specs/halcyon-sim.yaml`); after every tick the simulation posts one
`halcyon.dirty.<domain>` STATE_UPDATE per changed slice to the daemon, and
ADR-132 turns each into a refetch of the queries that declared it.

```bash
cargo test                       # the fight, replay determinism, refusals
cargo run --example duel         # how each power allocation fares
HALCYON_DAEMON_URL=http://localhost:4504/graphql cargo run   # serve on :5201
```

| Env | Default | |
|---|---|---|
| `HALCYON_SIM_PORT` | `5201` | HTTP port |
| `HALCYON_SEED` | `42` | Scenario seed; `POST /api/commands/reset {"seed":N}` changes it |
| `HALCYON_DAEMON_URL` | unset | Daemon GraphQL endpoint; unset, no state keys are sent |

Orders apply at the next tick and are answered in character. A refusal is a
200 with `accepted: false` and the officer's reason — never a transport error.
