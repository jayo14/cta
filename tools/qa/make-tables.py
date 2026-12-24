# Usage: python3 -I make-tables.py <before_dir> <after_dir>. Markdown tables; same definitions as qa-stats.py.
import sys, os
import numpy as np
from PIL import Image
before, after = sys.argv[1], sys.argv[2]
HOURS = [("7p5", "07:30"), ("10p5", "10:30"), ("13", "13:00"), ("16p5", "16:30"), ("18", "18:00"), ("19p2", "19:12"), ("21p5", "21:30")]
def stats(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32) / 255.0
    L = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    mn = a.min(axis=2); mx = a.max(axis=2)
    H = a.shape[0]
    return dict(mean=L.mean() * 100, white=(mn >= 0.92).mean() * 100, hot=(mx >= 0.98).mean() * 100,
                crush=(L <= 0.04).mean() * 100, crush_low=(L[int(H * 0.6):] <= 0.04).mean() * 100)
def fmt(s):
    return f"{s['mean']:.1f} / {s['white']:.2f} / {s['hot']:.2f} / {s['crush']:.1f} / {s['crush_low']:.1f}"
print("| Hour | View | Before: mean / white% / hot% / crush% / crush% bottom 40% | After: same five numbers |")
print("|---|---|---|---|")
for tag, label in HOURS:
    for view, fn in [("lib (photo camera)", f"lib-{tag}.png"), ("player (follow camera)", f"player-{tag}.png")]:
        pb, pa = os.path.join(before, fn), os.path.join(after, fn)
        if os.path.exists(pb) and os.path.exists(pa):
            print(f"| {label} | {view} | {fmt(stats(pb))} | {fmt(stats(pa))} |")
