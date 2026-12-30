#!/bin/bash
# heads.sh SKIN hair hair … : each style from three-quarter front and back; six to a row; shots/h.jpg
S=$1; shift; node -e '
const {execFileSync}=require("child_process"),fs=require("fs"),names=process.argv.slice(2),skin=+process.argv[1]; let k=0; for(let i=0;i<names.length;i+=6){ const roles=names.slice(i,i+6).map((h,j)=>({f:(i+j)%12,hair:h,skin:(skin+i+j)%7})); execFileSync("node",["mk.cjs",`g_${k}.json`,JSON.stringify(roles)],{env:{...process.env,Y:"1.5",GAP:"0.42",TURNS:"[-0.55,2.7]"}}); k++; } fs.writeFileSync("n.txt",""+k)' $S "$@"
N=$(cat n.txt); rm -f shots/q??.jpg
./with.sh "p=''; for k in \$(seq 0 $((N-1))); do W=1800 H=430 node lab.cjs \$PORT q\$k \"\$(cat g_\$k.json)\" > dq\$k.log 2>&1 & p=\"\$p \$!\"; [ \$(( (k+1) % 3 )) = 0 ] && { wait \$p; p=''; }; done; [ -n \"\$p\" ] && wait \$p"
grep -hi error dq?.log | head -3 | cut -c1-300 | grep . && exit 1; cd shots; ~/.cache/plot/v/bin/python -c "
from PIL import Image; import os
W=Image.new('RGB',(1800,430*2*$N))
for r in range($N):
    for c in range(2):
        f=f'q{r}{c}.jpg'
        if os.path.exists(f): W.paste(Image.open(f),(0,430*(2*r+c)))
W.save('h.jpg',quality=90)"
