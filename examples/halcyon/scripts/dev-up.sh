#!/usr/bin/env bash
# Boots Halcyon locally, no docker: the simulation, the control plane, four
# station MFEs (static + BFF) and the shell. Idempotent — frees each port
# first. Build first: `npm run build` at the repo root, then per MFE
# `npm install --legacy-peer-deps`, copy dist/runtime into
# node_modules/@seans-mfe-tool/runtime, `npx mesh build && npx rspack build`
# (README.md has the whole runbook).
set -uo pipefail
FLEET="$(cd "$(dirname "$0")/.." && pwd)"
CONTROL_PLANE="$(cd "$FLEET/../../packages/control-plane" && pwd)"
LOGS=${LOGS:-/tmp/halcyon-logs}
mkdir -p "$LOGS"

for svc in registry daemon; do
  if [ ! -d "$CONTROL_PLANE/$svc/node_modules" ]; then
    echo "── Installing control-plane/$svc deps (first run) ──"
    ( cd "$CONTROL_PLANE/$svc" && npm ci --omit=dev --no-audit --no-fund ) || {
      echo "control-plane/$svc install failed" >&2; exit 1; }
  fi
done

free_port() {
  # -k kills every process holding the port — npx's child as well as npx.
  fuser -k "$1"/tcp >/dev/null 2>&1 && sleep 0.5
  return 0
}

echo "── Control plane ───────────────────────────────────────"
free_port 4500
( cd "$CONTROL_PLANE/registry" && PORT=4500 REGISTRY_TOKEN="${REGISTRY_TOKEN:-local-dev-only}" \
    nohup node simple-registry.js > "$LOGS/registry.log" 2>&1 & )
sleep 2
free_port 4504
( cd "$CONTROL_PLANE/daemon" && DAEMON_PORT=4504 REGISTRY_HOST=localhost REGISTRY_PORT=4500 \
    nohup node simple-daemon.js > "$LOGS/daemon.log" 2>&1 & )
echo "  registry → :4500 · daemon → :4504"

echo "── Simulation ──────────────────────────────────────────"
free_port 5201
( cd "$FLEET/halcyon-sim" && cargo build --release -q ) > "$LOGS/sim-build.log" 2>&1 || {
  echo "halcyon-sim build failed (see $LOGS/sim-build.log)" >&2; exit 1; }
( cd "$FLEET/halcyon-sim" && HALCYON_SIM_PORT=5201 HALCYON_DAEMON_URL=http://localhost:4504/graphql \
    nohup ./target/release/halcyon-sim > "$LOGS/sim.log" 2>&1 & )
echo "  halcyon-sim → :5201 (state keys → daemon)"

echo "── Stations ────────────────────────────────────────────"
for entry in "halcyon-bridge:5210" "halcyon-helm:5211" "halcyon-tactical:5212" "halcyon-engineering:5213"; do
  mfe=${entry%%:*}; port=${entry##*:}
  free_port "$port"
  ( cd "$FLEET/$mfe" && PORT=$port nohup npx ts-node server.ts > "$LOGS/$mfe.log" 2>&1 & )
  echo "  $mfe → :$port (static + /graphql)"
done

echo "── Shell ───────────────────────────────────────────────"
free_port 5200
( cd "$FLEET/shell" && nohup npx rspack serve > "$LOGS/shell.log" 2>&1 & )
echo "  halcyon-shell → :5200"

echo
echo "Waiting for everything to come up…"
sleep 15
for port in 4500 4504 5201 5210 5211 5212 5213 5200; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$port/" 2>/dev/null)
  printf "  :%s %s\n" "$port" "$code"
done
echo
echo "Next: ./scripts/register.sh && ./scripts/bridge.sh — then open http://localhost:5200"
