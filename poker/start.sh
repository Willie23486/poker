#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR"

echo "WilliesLabs is running at http://localhost:8080"
echo "Press Ctrl+C to stop."
python3 -m http.server 8080
