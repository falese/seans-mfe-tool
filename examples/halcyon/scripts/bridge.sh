#!/usr/bin/env bash
# Puts the bridge on screen: sends halcyon.root; the registry places the
# bridge into the shell's root and each station into the bridge slot named
# for it (control-plane/control-plane.yaml).
set -euo pipefail
exec "$(dirname "$0")/send-action.sh" halcyon.root
