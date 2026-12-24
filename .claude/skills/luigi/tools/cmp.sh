#!/bin/bash
# cmp.sh OUT view...  : photo above model, from the same solved camera
P=${LUIGI_VENV:-$HOME/.luigi}/bin/python; O=$1; shift; export PYTHONPATH=$PWD:$PWD/../../tools PYTHONDONTWRITEBYTECODE=1; n=0
for v in "$@"; do "$P" - "$v" <<'PY'
import json,sys; v=sys.argv[1]; json.dump(json.load(open('cams.json'))[v],open(f'out/c_{v}.json','w'))
PY
wh=$("$P" -c "import json;print('%dx%d'%tuple(json.load(open('photos.json'))['photos']['$v']['size']))")
"$P" ../../tools/shot.py out/car.blend out/cmp_$v.png photo:out/c_$v.json:$wh ${SAMPLES:-8} 900 2>&1 | grep -iE 'error|trace' & n=$((n+1)); [ $((n%2)) = 0 ] && wait; done; wait
"$P" - "$O" "$@" <<'PY'
import sys,json; from PIL import Image
o,*v=sys.argv[1:]; ph=json.load(open('photos.json'))['photos']; W=Image.new('RGB',(900*len(v),1360))
for i,n in enumerate(v):
    a=Image.open(ph[n]['file']).convert('RGB').resize((900,675)); b=Image.open(f'out/cmp_{n}.png').convert('RGB').resize((900,675)); W.paste(a,(900*i,0)); W.paste(b,(900*i,685))
W.save(o)
PY
