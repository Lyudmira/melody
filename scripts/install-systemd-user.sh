#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
mkdir -p "$UNIT_DIR"
install -m 0644 "$ROOT_DIR/systemd/melody-web.service" "$UNIT_DIR/melody-web.service"
install -m 0644 "$ROOT_DIR/systemd/melody-generation-worker.service" "$UNIT_DIR/melody-generation-worker.service"
install -m 0644 "$ROOT_DIR/systemd/melody-object-cleanup.service" "$UNIT_DIR/melody-object-cleanup.service"
install -m 0644 "$ROOT_DIR/systemd/melody-object-cleanup.timer" "$UNIT_DIR/melody-object-cleanup.timer"
install -m 0644 "$ROOT_DIR/systemd/melody.target" "$UNIT_DIR/melody.target"
systemctl --user daemon-reload
systemctl --user enable melody.target melody-object-cleanup.timer
echo "Installed Melody user units in $UNIT_DIR"
