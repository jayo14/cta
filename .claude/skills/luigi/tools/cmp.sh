#!/bin/bash
# cmp.sh OUT view...  : photo above model, from the same solved camera
P=${LUIGI_VENV:-$HOME/.cache/luigi/venv}/bin/python; O=$1; shift; export PYTHONPATH=$PWD:$PWD/../../tools PYTHONDONTWRITEBYTECODE=1; n=0
for v in "$@"; do "$P" - "$v" <<'PY'
import json,sys; v=sys.argv[1]; json.dump(json.load(open('cams.json'))[v],open(f'out/c_{v}.json','w'))
PY
wh=$("$P" -c "import json;print('%dx%d'%tuple(json.load(open('photos.json'))['photos']['$v']['size']))")
"$P" ../../tools/shot.py out/car.blend out/cmp_$v.png photo:out/c_$v.json:$wh ${SAMPLES:-8} 900 2>&1 | grep -iE 'error|trace' & n=$((n+1)); [ $((n%2)) = 0 ] && wait; done; wait
"$P" - "$O" "$@" <<'PY'
import sys,json; from PIL import Image
o,*v=sys.argv[1:]; ph=json.load(open('photos.json'))['photos']; S=ph[v[0]]['size']; HH=900*S[1]//S[0]; W=Image.new('RGB',(900*len(v),2*HH+10))
for i,n in enumerate(v):
    a=Image.open(ph[n]['file']).convert('RGB'); c=json.load(open(f'out/c_{n}.json'))
    if len(c)>9:                                                       # straighten the photo the way the lens bent it, to lie over the model
        import numpy as np; w,h=a.size; Y,X=np.mgrid[0:h,0:w]; u,v=(X-c[7])/c[6],(Y-c[8])/c[6]; k=1+c[9]*(u*u+v*v); q=np.asarray(a); a=Image.fromarray(q[np.clip(c[8]+c[6]*v*k,0,h-1).astype(int),np.clip(c[7]+c[6]*u*k,0,w-1).astype(int)])
    a=a.resize((900,HH)); b=Image.open(f'out/cmp_{n}.png').convert('RGB').resize((900,HH)); W.paste(a,(900*i,0)); W.paste(b,(900*i,HH+10))
W.save(o)
PY
