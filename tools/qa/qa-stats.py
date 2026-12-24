import sys, os
from PIL import Image
import numpy as np
def stats(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255.0
    L = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    mn = a.min(axis=2); mx = a.max(axis=2)
    h = a.shape[0]
    return dict(mean=L.mean()*100, p50=np.percentile(L,50)*100, p99=np.percentile(L,99)*100,
                white=(mn >= 0.92).mean()*100,   # all channels near white: washed out
                hot=(mx >= 0.98).mean()*100,     # any channel saturated (incl. saturated blue sky)
                crush=(L <= 0.04).mean()*100,
                spread=(np.percentile(L,95)-np.percentile(L,5))*100,
                horizon=(a[int(h*0.28), :, :].mean(axis=0)*255).astype(int))
print(f"{'shot':24s} {'mean':>6s} {'p50':>6s} {'p99':>6s} {'white%':>7s} {'hot%':>6s} {'crush%':>7s} {'range':>6s}  horizon-RGB")
for f in sys.argv[1:]:
    s = stats(f)
    print(f"{os.path.basename(f):24s} {s['mean']:6.1f} {s['p50']:6.1f} {s['p99']:6.1f} {s['white']:7.2f} {s['hot']:6.2f} {s['crush']:7.2f} {s['spread']:6.1f}  {s['horizon']}")
