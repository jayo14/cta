#!/bin/bash
# go.sh TILE SAMPLES 'view:mode[:look[:lens]]' …
cd "${PLOT:-.}"; T=$1; N=$2; shift 2; rm -f s?.png sheet.png; i=0; F=""; for v in "$@"; do IFS=: read a b c d <<< "$v"; PYTHONPATH=$PWD ~/.cache/luigi/venv/bin/python shot.py s$i.png $a $b $T $N ${c:--30} ${d:-120} 2>&1 | grep -iE "^[a-z]*error|line [0-9]+, in|triangles" | sort -u & F="$F s$i.png"; i=$((i+1)); [ $((i%2)) = 0 ] && wait; done; wait
~/.cache/plot/v/bin/python - $F <<'P'
import sys; from PIL import Image
I=[Image.open(f).convert('RGB') for f in sys.argv[1:]]; W=Image.new('RGB',(sum(i.width for i in I),I[0].height)); x=0
for i in I: W.paste(i,(x,0)); x+=i.width
W.save('sheet.png'); print(W.size)
P
