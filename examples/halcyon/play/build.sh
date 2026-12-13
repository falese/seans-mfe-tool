#!/usr/bin/env bash
# Builds the serverless Halcyon into dist/: the simulation for wasm32, its
# wasm-bindgen glue, the four stations' query declarations from their
# manifests, and one page bundling the stations.
#
# Needs: cargo with the wasm32-unknown-unknown target, the wasm-bindgen CLI
# (0.2.128, as check:rust-wasm), and each station installed per ../README.md.
set -euo pipefail
PLAY="$(cd "$(dirname "$0")" && pwd)"
H="$(dirname "$PLAY")"

( cd "$PLAY/sim-wasm" && cargo build --release --target wasm32-unknown-unknown -q )
wasm-bindgen --target web --out-dir "$PLAY/src/pkg" --out-name halcyon_sim \
  "$PLAY/sim-wasm/target/wasm32-unknown-unknown/release/halcyon_sim_wasm.wasm"

# Each station's data.queries, exactly as its manifest declares them.
node -e '
const yaml = require(process.argv[1]);
const fs = require("fs");
const out = {};
for (const m of ["halcyon-bridge", "halcyon-helm", "halcyon-tactical", "halcyon-engineering"]) {
  out[m] = yaml.load(fs.readFileSync(process.argv[2] + "/" + m + "/mfe-manifest.yaml", "utf8")).data.queries;
}
fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 2) + "\n");
' "$H/../../node_modules/js-yaml" "$H" "$PLAY/src/queries.json"

"$H/halcyon-bridge/node_modules/.bin/rspack" build -c "$PLAY/rspack.config.js"
ls -la "$PLAY/dist"
