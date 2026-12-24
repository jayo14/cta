#!/bin/bash
# bench.sh OUT.png VIEW... : renders two at a time, photo views come with their photo above. PAINT=yellow gives the photo's colours.
P=${LUIGI_VENV:-$HOME/.cache/luigi/venv}/bin/python; o=$1; shift; n=0; export PYTHONDONTWRITEBYTECODE=1
for v in "$@"; do $P look.py "$PWD/out/look_$v.png" $v ${SAMPLES:-10} ${WIDTH:-700} 2>&1 | grep -E '^Traceback|Error' & n=$((n+1)); [ $((n%2)) = 0 ] && wait; done; wait
$P - "$o" "$@" <<'P'
import sys,os; from PIL import Image
o,*v=sys.argv[1:]; C=[]
for n in v:
    a=Image.open(f'out/look_{n}.png').convert('RGB')
    if os.path.exists(f'photo_{n}.png'): b=Image.open(f'photo_{n}.png').convert('RGB').resize(a.size,1); c=Image.new('RGB',(a.width,a.height*2)); c.paste(b,(0,0)); c.paste(a,(0,a.height)); a=c
    C.append(a)
h=max(c.height for c in C); W=Image.new('RGB',(sum(c.width for c in C),h),(90,90,90)); x=0
for c in C: W.paste(c,(x,0)); x+=c.width
W.save(o)
P
