#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

PORT="${MELODY_PORT:-3010}"
PID_FILE="$ROOT_DIR/.melody.pid"
STARTUP_LOG="$(mktemp "${TMPDIR:-/tmp}/melody-start.XXXXXX")"

RUN_BUILD=0
BUILD_FLAG_SET=0

usage() {
  cat <<'EOF'
Usage:
  scripts/nohup-start.sh [--build] [--no-build]

Options:
  --build      Run npm run build before start (recommended on first run or after code changes)
  --no-build   Use existing .next build output without rebuilding
EOF
}

while (( "$#" )); do
  case "$1" in
    --build)
      RUN_BUILD=1
      BUILD_FLAG_SET=1
      ;;
    --no-build)
      RUN_BUILD=0
      BUILD_FLAG_SET=1
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1"
      usage
      exit 1
      ;;
  esac
  shift
done

if [[ "$BUILD_FLAG_SET" == "0" ]]; then
  RUN_BUILD=1
fi

if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE")"
  if ps -p "$OLD_PID" > /dev/null 2>&1; then
    echo "Stopping old Melody process: $OLD_PID"
    kill "$OLD_PID" || true
    for _ in {1..20}; do
      if ps -p "$OLD_PID" > /dev/null 2>&1; then
        sleep 0.3
      else
        break
      fi
    done
    if ps -p "$OLD_PID" > /dev/null 2>&1; then
      kill -9 "$OLD_PID" || true
    fi
  fi
  rm -f "$PID_FILE"
fi

if [[ "$RUN_BUILD" == "1" && ! -d "$ROOT_DIR/node_modules" ]]; then
  echo "Error: node_modules not found. Run npm ci first."
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm not found in PATH."
  exit 1
fi

if [[ "$RUN_BUILD" == "1" ]]; then
  echo "Building Melody..."
  npm run build
fi

NEXT_BIN="$ROOT_DIR/node_modules/.bin/next"
if [[ ! -x "$NEXT_BIN" ]]; then
  echo "Error: next binary not found: $NEXT_BIN"
  exit 1
fi

echo "Starting Melody with nohup on :$PORT..."
NODE_ENV=production nohup "$NEXT_BIN" start -p "$PORT" > "$STARTUP_LOG" 2>&1 < /dev/null &
NEW_PID=$!
echo "$NEW_PID" > "$PID_FILE"

STARTUP_CONFIRMED=0
for _ in {1..40}; do
  if ! kill -0 "$NEW_PID" 2>/dev/null; then
    wait "$NEW_PID" || START_EXIT_CODE=$?
    rm -f "$PID_FILE"
    echo "Error: Melody failed to start (exit code ${START_EXIT_CODE:-1})."
    cat "$STARTUP_LOG"
    rm -f "$STARTUP_LOG"
    exit "${START_EXIT_CODE:-1}"
  fi

  if grep -q "Ready in" "$STARTUP_LOG"; then
    STARTUP_CONFIRMED=1
    break
  fi

  sleep 0.25
done

disown "$NEW_PID" || true
cat "$STARTUP_LOG"
rm -f "$STARTUP_LOG"
if [[ "$STARTUP_CONFIRMED" == "1" ]]; then
  echo "Melody is ready. PID=$NEW_PID"
else
  echo "Melody is running, but readiness was not confirmed within 10 seconds. PID=$NEW_PID"
fi
echo "Port: $PORT"
