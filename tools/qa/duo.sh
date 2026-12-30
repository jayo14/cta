#!/bin/bash
# duo.sh H PREFIX1 PREFIX2 : g1.json and g2.json at once, joined in shots/h.jpg
H=$1; ./with.sh "W=1800 H=$H node lab.cjs \$PORT h \"\$(cat g1.json)\" > d1.log 2>&1 & a=\$!; W=1800 H=$H node lab.cjs \$PORT i \"\$(cat g2.json)\" > d2.log 2>&1 & b=\$!; wait \$a \$b"; grep -hiE "error|no " d1.log d2.log | cut -c1-300 | head -5; cd shots; ~/.cache/plot/v/bin/python - $H <<'P'
import sys,os; from PIL import Image
f=[n for n in ('h0','h1','i0','i1') if os.path.exists(n+'.jpg')]; H=int(sys.argv[1]); W=Image.new('RGB',(1800,H*len(f)))
for k,n in enumerate(f): W.paste(Image.open(n+'.jpg'),(0,H*k))
W.save('h.jpg',quality=92)
P
