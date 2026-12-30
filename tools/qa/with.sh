#!/bin/bash
# Runs commands with the game's dev server up, then stops it: ./with.sh 'commands'
# Commands run in this folder (tools/qa) with PORT set; pictures land in tools/qa/shots.
set -e
CTA=${CTA:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}
QA="$CTA/tools/qa"; mkdir -p "$QA/shots"
export PORT=${PORT:-5173} CTA
cd "$CTA/apps/client"
node node_modules/vite/bin/vite.js --port "$PORT" --strictPort > "/tmp/cta-vite-$PORT.log" 2>&1 & S=$!
trap 'kill $S 2>/dev/null' EXIT
for i in $(seq 80); do curl -s -o /dev/null "http://localhost:$PORT/" && break; sleep .25; done
cd "$QA"; eval "$1"
