#!/usr/bin/env bash
# Boots the whole Meridian Station stack locally, no docker: three APIs,
# control plane, six MFE servers, shell. Idempotent — kills whatever holds
# each port first. Build the repo (npm run build) and each MFE's dist
# before running; see STATION-DEMO.md for the full runbook.
#
# The BFF upstreams address APIs by compose service name (the specs'
# servers: entries), so local runs need those names to resolve to
# localhost — add once:
#   echo "127.0.0.1 harbormaster-api stellar-ledger-api station-os-api" | sudo tee -a /etc/hosts
set -uo pipefail
STATION="$(cd "$(dirname "$0")/.." && pwd)"
# The registry and daemon are platform code shared with abc-kids, not this
# fleet's own (packages/control-plane, ADR-078 §1). Only rules.json is local.
CONTROL_PLANE="$(cd "$STATION/../../packages/control-plane" && pwd)"
LOGS=${LOGS:-/tmp/meridian-logs}
mkdir -p "$LOGS"

# The control plane runs as a container in compose; this no-docker path runs it
# straight from source, so it needs its own deps. They are deliberately not part
# of the root workspace install (see packages/control-plane/README.md).
for svc in registry daemon; do
  if [ ! -d "$CONTROL_PLANE/$svc/node_modules" ]; then
    echo "── Installing control-plane/$svc deps (first run) ──"
    ( cd "$CONTROL_PLANE/$svc" && npm ci --omit=dev --no-audit --no-fund ) || {
      echo "control-plane/$svc install failed" >&2; exit 1; }
  fi
done

free_port() {
  local pid
  pid=$(fuser "$1"/tcp 2>/dev/null | tr -d ' ')
  [ -n "$pid" ] && kill "$pid" 2>/dev/null && sleep 0.5
  return 0
}

echo "── APIs ────────────────────────────────────────────────"
for entry in "harbormaster-api:5101" "stellar-ledger-api:5102" "station-os-api:5103"; do
  api=${entry%%:*}; port=${entry##*:}
  free_port "$port"
  ( cd "$STATION/apis/$api" && PORT=$port NODE_ENV=development SEED_DATA=true \
      nohup node src/index.js > "$LOGS/$api.log" 2>&1 & )
  echo "  $api → :$port"
done

echo "── Control plane ───────────────────────────────────────"
free_port 4500
# The registry refuses writes without a token (ADR-124); this is the published
# development one, as in docker-compose.yaml — register-station.sh sends the same.
( cd "$CONTROL_PLANE/registry" && PORT=4500 REGISTRY_TOKEN="${REGISTRY_TOKEN:-local-dev-only}" \
    nohup node simple-registry.js > "$LOGS/registry.log" 2>&1 & )
sleep 2
free_port 4504
( cd "$CONTROL_PLANE/daemon" && DAEMON_PORT=4504 REGISTRY_HOST=localhost REGISTRY_PORT=4500 \
    nohup node simple-daemon.js > "$LOGS/daemon.log" 2>&1 & )
echo "  registry → :4500 · daemon → :4504"

echo "── Rust browser build ──────────────────────────────────"
# crew-services' PayStatus is placed from its Rust build (ADR-103), which its
# server serves from rust/web/www under /wasm/. The Docker image builds it; this
# path needs the host to. Skipped when already built — delete www/pkg to rebuild.
WASM_WWW="$STATION/meridian-crew-services/rust/web/www"
if [ -f "$WASM_WWW/pkg/mfe_bg.wasm" ]; then
  echo "  meridian-crew-services-wasm → already built"
elif command -v cargo >/dev/null && command -v wasm-bindgen >/dev/null; then
  bash "$STATION/meridian-crew-services/rust/web/build.sh" > "$LOGS/crew-wasm-build.log" 2>&1 \
    && echo "  meridian-crew-services-wasm → built" \
    || echo "  meridian-crew-services-wasm → BUILD FAILED (see $LOGS/crew-wasm-build.log)"
else
  echo "  meridian-crew-services-wasm → SKIPPED: needs cargo, the wasm32 target and wasm-bindgen-cli"
  echo "    (rust/web/README.md); the status rail stays empty when Crew Services opens"
fi

echo "── MFEs ────────────────────────────────────────────────"
free_port 5001
( cd "$STATION/meridian-console" && nohup npx serve dist -p 5001 --cors > "$LOGS/console.log" 2>&1 & )
echo "  meridian-console → :5001 (static)"
for entry in "meridian-docking-control:5002" "meridian-life-support:5003" \
             "meridian-cargo-ops:5004" "meridian-crew-services:5005" "meridian-concourse:5006" \
             "meridian-arrivals:5008" "meridian-ledger:5009" "meridian-operators:5010"; do
  mfe=${entry%%:*}; port=${entry##*:}
  free_port "$port"
  ( cd "$STATION/$mfe" && PORT=$port nohup npx ts-node server.ts > "$LOGS/$mfe.log" 2>&1 & )
  echo "  $mfe → :$port (static + /graphql)"
done

echo "── Shell ───────────────────────────────────────────────"
free_port 5000
( cd "$STATION/shell" && nohup npx rspack serve > "$LOGS/shell.log" 2>&1 & )
echo "  meridian-shell → :5000"

echo
echo "Waiting for everything to come up…"
sleep 12
for port in 5101 5102 5103 5001 5002 5003 5004 5005 5006 5008 5009 5010 5000; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$port/" 2>/dev/null)
  printf "  :%s %s\n" "$port" "$code"
done

echo
echo "Next: ./scripts/register-station.sh && ./scripts/console.sh — then open http://localhost:5000"
