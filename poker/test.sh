#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR"

if command -v node >/dev/null 2>&1; then
  node tests/poker-engine.test.js
  node tests/hand-history.test.js
elif command -v osascript >/dev/null 2>&1; then
  awk '1' poker-engine.js tests/poker-engine.test.js | osascript -l JavaScript
  awk '1' hand-history.js tests/hand-history.test.js | osascript -l JavaScript
else
  echo "Tests require Node.js or macOS JavaScript for Automation." >&2
  exit 1
fi

if command -v python3 >/dev/null 2>&1; then
  python3 tests/verify_project.py
fi
