#!/bin/bash
# trio.sh 'ROLE JSON' … : each person from the front, three-quarter, side and back; rows in shots/h.jpg
N=$#; i=0; for r in "$@"; do node -e '
const {execFileSync}=require("child_process"),fs=require("fs"); execFileSync("node",["mk.cjs","gt.json",process.argv[1].startsWith("[")?process.argv[1]:"["+process.argv[1]+"]"],{env:{...process.env,Y:"1.5",GAP:"0.4",TURNS:"[0,-0.7,-1.57,3.14]"}}); const o=JSON.parse(fs.readFileSync("gt.json")); const cam=[[0,1.6,1.15,0,1.52,0,24]]; for(const s of o.sets) s.cam=cam; fs.writeFileSync("g_"+process.argv[2]+".json",JSON.stringify(o));' "$r" $i; i=$((i+1)); done
rm -f shots/q??.jpg; ./with.sh "p=''; for k in \$(seq 0 $((N-1))); do W=480 H=480 node lab.cjs \$PORT q\$k \"\$(cat g_\$k.json)\" > dq\$k.log 2>&1 & p=\"\$p \$!\"; [ \$(( (k+1) % 3 )) = 0 ] && { wait \$p; p=''; }; done; [ -n \"\$p\" ] && wait \$p"; grep -hi error dq?.log | head -3 | cut -c1-300 | grep . && exit 1; cd shots; ~/.cache/plot/v/bin/python -c "
from PIL import Image; import os
W=Image.new('RGB',(1920,480*$N))
for r in range($N):
    for c in range(4):
        f=f'q{r}{c}.jpg'
        if os.path.exists(f): W.paste(Image.open(f),(480*c,480*r))
W.save('h.jpg',quality=92)"
