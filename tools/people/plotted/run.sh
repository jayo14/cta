#!/bin/bash
# run.sh shape FACE…        plot to surface (solve, head), side by side
# run.sh skin FACE…         skin picture, then compare with the picture and correct, twice
# run.sh paint FACE…        the skin picture again, with the corrections already found
# run.sh hair FACE:STYLE…    a hairstyle for a face
# run.sh shots TILE SAMPLES FACE:VIEW:MODE[:LOOK[:LENS[:HAIR]]] …   studio pictures in $PLOT/r
export PLOT=${PLOT:-$PWD}; H=$(cd "$(dirname "$0")" && pwd); export H PYTHONPATH=$H PYTHONDONTWRITEBYTECODE=1 PY=${PY:-$HOME/.cache/plot/v/bin/python} BPY=${BPY:-$HOME/.cache/luigi/venv/bin/python}
shape() { FACE=$PLOT/f/$1; export FACE; $PY $H/solve.py && $PY $H/head.py; }
shot() { IFS=: read f v m l z h <<< "$3"; FACE=$PLOT/f/$f HAIR=${h:-wrap} $BPY $H/shot.py $PLOT/r/${f}_${v}_$m${h:+_$h}.png $v $m $1 $2 ${l:--34} ${z:-200} 2>&1 | grep -iE "^[a-z]*error|line [0-9]+, in"; }
skin() { export FACE=$PLOT/f/$1; rm -f $FACE/corr.npy; for i in 1 2; do TEX=1536 $PY $H/skin.py; shot 400 8 $1:front:tex; $PY $H/match.py $PLOT/r/$1_front_tex.png 400 -34 200; done; TEX=${TEX:-2048} $PY $H/skin.py; }
hair() { IFS=: read f h <<< "$1"; FACE=$PLOT/f/$f $PY $H/hair.py $h; }
paint() { FACE=$PLOT/f/$1 $PY $H/skin.py; }
export -f shape shot skin paint hair; c=$1; shift; [ "$c" = skin ] && [ ! -f $PLOT/ear.npy ] && FACE=$PLOT/f/reference $PY $H/skin.py
case $c in shape|skin|paint|hair) printf '%s\n' "$@" | xargs -P 2 -I{} bash -c "$c {}";; shots) t=$1; n=$2; shift 2; printf '%s\n' "$@" | xargs -P 2 -I{} bash -c "shot $t $n {}";; esac
