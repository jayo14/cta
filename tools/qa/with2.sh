#!/bin/bash
# like with.sh, with a second server ($PORT2) for the unchanged version in headtree/: with2.sh 'commands'
export PORT=${PORT:-5173} PORT2=${PORT2:-5174}; S=/tmp/cta-qa; C="$CTA"/apps/client
(cd $C && exec node node_modules/vite/bin/vite.js --port $PORT --strictPort > $S/vite-$PORT.log 2>&1) & A=$!
(cd $S/headtree/apps/client && exec node zz-serve.mjs $PORT2 $S/vitecache2 > $S/vite-$PORT2.log 2>&1) & B=$!
trap 'kill $A $B 2>/dev/null' EXIT
for p in $PORT $PORT2; do for i in $(seq 60); do curl -s -o /dev/null http://localhost:$p/ && break; sleep .25; done; done
cd $S/play; eval "$1"
