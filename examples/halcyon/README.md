# Halcyon — a bridge simulator on SMT

One frigate, one hostile cruiser, and a reactor that cannot feed everything at
once. Four bridge stations, built as separate MFEs in two frameworks and composed
by the control plane, crew the ship against an authoritative Rust simulation.
The design, including the later milestones, is in [`DESIGN.md`](DESIGN.md).

| Piece | What it is | Port |
|---|---|---|
| `halcyon-sim` | Rust simulation, the oracle every order goes through. Seeded and deterministic | 5201 |
| `halcyon-bridge` | React. Alert, clock, ship's log; provides the `helm` / `tactical` / `engineering` slots | 5210 |
| `halcyon-helm` | Solid. Compass rose, heading and throttle orders | 5211 |
| `halcyon-tactical` | React. 2D plot, target lock, beams, torpedoes, shield facings | 5212 |
| `halcyon-engineering` | React. Reactor allocation, presets, overload and heat, damage | 5213 |
| `shell` | The generic daemon-driven layout host | 5200 |
| control plane | `packages/control-plane` registry and daemon; this fleet owns only `control-plane/rules.json` | 4500 / 4504 |

## How the screens stay live (ADR-132)

No station polls. After every tick the simulation posts one
`halcyon.dirty.<domain>` STATE_UPDATE per slice that changed. The daemon echoes
it to the shell, the shell routes it down each mounted MFE's channel, and the
runtime re-runs every query whose manifest entry names that key:

```yaml
data:
  queries:
    - name: plot
      refetchOn: [halcyon.dirty.contacts]
```

React stations read with `useMfeQuery(mfe, 'plot', DOC)`. The Solid helm uses a
small local `createMfeQuery` until the lane gets its own helper (#484). Each
station pays only for its own slice. In one engagement, engineering refetched
twice because the allocation never changed, while tactical refetched about 170
times.

Declared queries skip the BFF's response cache (ADR-133). The runtime marks
each fetch with `X-SMT-Query`, and the generated `.meshrc.yaml` doesn't cache
requests that carry it. Otherwise the default five-minute cache would answer
every refetch with the old result.

## Play it without running anything

`play/` builds a serverless Halcyon: the same simulation compiled to
WebAssembly, and the same four station components in one page. A small
in-page stand-in (`play/src/ship.ts`) replaces the BFF and the control plane.
It answers queries from the simulation and, after each tick, re-runs every
query whose manifest `refetchOn` names a changed slice, as ADR-132's runtime
does. What it doesn't exercise is the composition: Module Federation, the
registry and the daemon.

```bash
./play/build.sh     # needs the wasm32 target, wasm-bindgen 0.2.128, and the stations installed
# dist/ is three static files; any static host serves it
SERVERLESS=1 SHELL_URL=http://localhost:8090/ CHROMIUM_PATH=… node e2e/engagement.js
```

## Run it

```bash
# once, at the repo root
npm run build

# once per MFE (and shell)
for d in halcyon-bridge halcyon-helm halcyon-tactical halcyon-engineering shell; do
  ( cd examples/halcyon/$d && npm install --legacy-peer-deps \
    && rm -rf node_modules/@seans-mfe-tool/runtime \
    && cp -r ../../../dist/runtime node_modules/@seans-mfe-tool/runtime \
    && { [ "$d" = shell ] || npx mesh build; } && npx rspack build )
done
```

The runtime is copied rather than symlinked, so the remote and the runtime share
one React.

```bash
cd examples/halcyon
./scripts/dev-up.sh            # sim, registry, daemon, four stations, shell
./scripts/register.sh          # control-plane/rules.json → registry
# open http://localhost:5200 and wait for "control plane: connected", then:
./scripts/bridge.sh            # halcyon.root → the bridge and its three stations
```

The engagement opens paused. Your first decision is engineering's: the default
split loses this fight. Then lock K-1 on the plot, close the range, resume the
clock and fire when the beams are charged.

## Checks

```bash
cd halcyon-sim && cargo test                    # the fight, replay, refusals
(cd <station> && npx jest)                      # per station
seans-mfe-tool compose:validate examples/halcyon --check
CHROMIUM_PATH=… node e2e/engagement.js          # played through the UI: expect victory
CHROMIUM_PATH=… LAZY=1 node e2e/engagement.js   # engineering idle: expect defeat
```

Reset the scenario (`curl -X POST localhost:5201/api/commands/reset`) before
each e2e run.
