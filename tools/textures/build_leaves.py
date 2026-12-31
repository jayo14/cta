"""Paint the leaf sheet every plant is made of, at the size leaves really have.

    python3 tools/textures/build_leaves.py apps/client/public/assets/textures/foliage/leaves.webp

Nothing is photographed or downloaded: each leaf is drawn as two halves folded along a midrib. Eight cells of 512 px, four across and
two down; the last two are one frond. Sizes are for a card this wide in the game (world/Trees.ts, CARD):

    broad A 1.5 m | broad B 1.5 m | almond 1.8 m | fine 1.1 m        mango and ficus leaves are 12-20 cm, almond 20-28 cm, hedge 4-6 cm
    mast    1.2 m | pine    2.0 m | coconut frond, 3.4 m              mast leaves 11-31 cm hanging down; pine "needles" 23-38 cm

How they grow follows Singapore's NParks and the Agroforestree database (docs/ASSET_RESEARCH.md) and the owner's drone video of the school.
"""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S, CELL = 2, 512; N = CELL * S  # drawn at twice the size
rnd = random.Random(5)


def mix(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def rgb(c, k=1.0): return tuple(int(max(0, min(255, v * k))) for v in c) + (255,)


def leaf(d, x, y, length, width, ang, col, bend=0.0, peak=.42, wave=0.0, fold=.17, rib=1.22):
    """One leaf from its stalk at (x, y), pointing `ang` degrees clockwise from up. `peak`: where it is widest; `bend`: how far it curls (degrees)."""
    n, L, R, M = 9, [], [], []; px, py, a = x, y, math.radians(ang); step = length / (n - 1); e = math.log(.5) / math.log(peak)
    for i in range(n):
        t = i / (n - 1); w = width / 2 * max(0, math.sin(math.pi * t ** e)) ** .85 if 0 < t < 1 else 0; w1, w2 = w * (1 + wave * math.sin(t * 17 + ang)), w * (1 + wave * math.sin(t * 15 + ang + 2))
        sx, sy = math.cos(a), math.sin(a); M.append((px, py)); L.append((px - sx * w1, py - sy * w1)); R.append((px + sx * w2, py + sy * w2))
        px += math.sin(a) * step; py -= math.cos(a) * step; a += math.radians(bend) / (n - 1)
    lit = 1 if math.cos(math.radians(ang - 45)) > 0 else -1  # light from the upper left picks out one half
    d.polygon(L + M[::-1], fill=rgb(col, 1 + fold * lit)); d.polygon(R + M[::-1], fill=rgb(col, 1 - fold * lit)); d.line(M[:-1], fill=rgb(col, rib), width=max(1, round(width * .07)))


def vary(c, lo, hi):
    """One leaf's own green: lighter or darker as a whole, a touch warmer or cooler."""
    k, w = rnd.uniform(lo, hi), rnd.uniform(-.06, .06); return (c[0] * k * (1 + w), c[1] * k, c[2] * k * (1 - w))


def twig(d, pts, w, col=(74, 62, 46)): d.line(pts, fill=rgb(col), width=max(1, round(w)), joint='curve')


def down(a, k):
    """Turn a direction (degrees) towards hanging by a share k."""
    r = math.radians(a); x, y = math.sin(r) * (1 - k), -math.cos(r) * (1 - k) + k; return math.degrees(math.atan2(x, -y))


def cell(w=1): im = Image.new('RGBA', (N * w, N)); return im, ImageDraw.Draw(im)


def broad(seed, greens, size, slim, rosettes=34, each=(6, 10), peak=.45, hang=.38, odd=(), wide=.375):
    """Sprigs with their leaves in whorls at the ends: mango, ficus, almond. Back leaves dark, front ones bright."""
    rnd.seed(seed); im, d = cell(); at = []
    for i in range(rosettes):
        a, r = i * 2.39996 + rnd.uniform(-.3, .3), wide * math.sqrt((i + .6) / rosettes) * rnd.uniform(.88, 1.1); at.append((N * (.5 + r * math.cos(a)), N * (.5 + r * math.sin(a) * .94), math.degrees(math.atan2(math.cos(a), -math.sin(a)))))
    rnd.shuffle(at)
    for x, y, a in at: twig(d, [(N * .5, N * .52), (N * .5 + (x - N * .5) * .55 + rnd.uniform(-20, 20), N * .52 + (y - N * .52) * .5), (x, y)], 7)
    for layer, k0, k1 in ((0, .42, .6), (1, .7, .92), (2, .92, 1.22)):
        for x, y, a in at if layer < 2 else at[::2] + at[1::3]:
            n = rnd.randint(*each); x, y = x + rnd.uniform(-16, 16) * (2 - layer), y + rnd.uniform(-16, 16) * (2 - layer)
            for j in sorted(range(n), key=lambda _: rnd.random()):
                b = down(a + (j / n - .5) * 300 + rnd.uniform(-22, 22), hang + rnd.uniform(-.12, .2)); L = N * rnd.uniform(*size) * (1.05 - .1 * layer); c = rnd.choice(odd) if odd and rnd.random() < .035 else rnd.choice(greens)
                leaf(d, x, y, L, L * rnd.uniform(*slim), b, vary(c, k0, k1), rnd.uniform(-30, 30), peak, .05)
    return im


def fine(seed, greens):
    rnd.seed(seed); im, d = cell()
    for i in range(26): a = rnd.uniform(0, 6.28); r = N * .42; twig(d, [(N * .5, N * .5), (N * .5 + r * .6 * math.cos(a + .2), N * .5 + r * .6 * math.sin(a + .2)), (N * .5 + r * math.cos(a), N * .5 + r * math.sin(a))], 4)
    for i in range(1500):
        k = i / 1500; a, r = rnd.uniform(0, 6.28), .455 * math.sqrt(rnd.random()) * (1 + .06 * math.sin(5 * i)); x, y = N * (.5 + r * math.cos(a)), N * (.5 + r * math.sin(a)); L = N * rnd.uniform(.038, .062)
        c = rnd.choice(greens); leaf(d, x, y, L, L * rnd.uniform(.42, .58), rnd.uniform(0, 360), vary(c, (.45 + .72 * k) * .9, (.45 + .72 * k) * 1.1), rnd.uniform(-20, 20), .5)
    return im


def mast(seed, greens):
    """Short twigs that hang, two rows of long wavy leaves down each: the weeping mast tree."""
    rnd.seed(seed); im, d = cell(); T = []
    for i in range(15): x0 = N * rnd.uniform(.16, .84); T.append((x0, N * rnd.uniform(-.01, .2), x0 + (x0 - N * .5) * .22 + rnd.uniform(-26, 26), N * rnd.uniform(.5, .8), i / 14))
    for x0, y0, x1, y1, k in T:
        twig(d, [(x0, y0), ((x0 + x1) / 2 + rnd.uniform(-10, 10), (y0 + y1) / 2), (x1, y1)], 5, (70, 78, 48)); n = int((y1 - y0) / (N * .022))
        for j in range(n):
            t = j / n; x, y, s = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1 if j % 2 else -1; L = N * rnd.uniform(.13, .215); c = mix(rnd.choice(greens), (118, 142, 62), .5 if t > .86 and rnd.random() < .5 else 0)
            leaf(d, x, y, L, L * rnd.uniform(.155, .21), 180 - s * rnd.uniform(9, 40) * (1 - .45 * t), vary(c, (.46 + .7 * k) * .86, (.46 + .7 * k) * 1.14), s * rnd.uniform(4, 22), .38, .17, .2)
    return im


def pine(seed, greens):
    """Whistling pine: jointed green twigs thin as string, hanging in bunches from fine branches."""
    rnd.seed(seed); im, d = cell(); B = []
    for i in range(17):
        a = math.radians(-122 + i * 15.25 + rnd.uniform(-6, 6)); r = N * rnd.uniform(.26, .42); x0, y0 = N * .5, N * .4; pts = [(x0 + r * t * math.sin(a), y0 - r * t * math.cos(a) * .8 + N * .07 * t * t) for t in (0, .35, .7, 1)]; B.append((pts, rnd.random())); twig(d, pts, 6, (84, 74, 60))
    H = []
    for pts, k in B:
        for j in range(21):
            t = rnd.uniform(.25, 1.0) ** .7 * 3; i = min(2, int(t)); f = t - i; H.append((pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, rnd.random(), pts[3][0] - N * .5))
    for x, y, k, out in sorted(H, key=lambda q: q[2]):
        L = N * rnd.uniform(.12, .27); a = math.radians(rnd.uniform(-34, 34) + out / N * 70); c = tuple(v * (.5 + .68 * k) for v in rnd.choice(greens)); p = []
        for q in range(6): t = q / 5; p.append((x + math.sin(a) * L * t * (1 - .35 * t), y + L * t * (.62 + .38 * t) * math.cos(a * .7)))
        d.line(p, fill=rgb(c), width=rnd.choice((4, 4, 5)), joint='curve')
    return im


def frond(seed, greens):
    """A coconut frond, its crown end on the left: narrow leaflets both sides, each folded and hanging at its tip."""
    rnd.seed(seed); im, d = cell(2); W = N * 2; mid = N * .5
    for layer in (0, 1):
        for i in range(88):
            t = i / 87; x = W * (.075 + .885 * t); L = N * .475 * math.sin(math.pi * min(1, .2 + t * .74)) ** .55 * rnd.uniform(.9, 1.04)
            for s in (-1, 1):
                if rnd.random() < .05: continue
                a = 90 + s * (62 - 30 * t + rnd.uniform(-5, 5)); c = mix(rnd.choice(greens), (150, 148, 74), rnd.random() ** 6)
                leaf(d, x + layer * 7, mid, L, N * .021, a, vary(c, .54 if not layer else .88, .7 if not layer else 1.14), -s * rnd.uniform(6, 26) * -1, .3, 0, .22, 1.3)
    d.polygon([(0, mid - 13), (W * .97, mid - 2), (W * .97, mid + 2), (0, mid + 13)], fill=(136, 138, 74, 255)); d.line([(0, mid - 5), (W * .9, mid - 1)], fill=(168, 168, 100, 255), width=5)
    return im


def bleed(im, tint):
    """Leaf colour under the clear parts, so that smaller versions of the picture get no dark or pale rim."""
    im = im.resize((im.width // S, im.height // S), Image.LANCZOS); a = np.asarray(im).astype(float); al = a[..., 3:4] / 255; base = np.ones(a.shape[:2] + (3,)) * np.array(tint, float) * .7
    for r in (28, 10, 3):
        blur = lambda q: np.asarray(Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float)
        k = blur(a[..., 3])[..., None] / 255; near = np.stack([blur(a[..., i] * al[..., 0]) for i in range(3)], -1) / np.maximum(k, 1e-3); w = np.clip(k * 6, 0, 1); base = base * (1 - w) + np.clip(near, 0, 255) * w
    a[..., :3] = np.where(a[..., 3:4] > 110, a[..., :3], base); return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


if __name__ == '__main__':
    MANGO, FICUS, ALMOND = [(66, 94, 42), (56, 84, 40), (82, 108, 48), (74, 98, 40)], [(78, 106, 46), (66, 96, 44), (94, 120, 54)], [(84, 114, 48), (72, 102, 44), (102, 128, 54)]
    HEDGE, MAST, PINE, PALM = [(84, 112, 44), (102, 128, 50), (70, 98, 42)], [(56, 88, 42), (46, 76, 38), (72, 102, 46)], [(92, 112, 78), (78, 98, 68), (108, 126, 88)], [(88, 114, 50), (76, 102, 46), (104, 126, 58)]
    sheet = Image.new('RGBA', (CELL * 4, CELL * 2)); put = lambda im, tint, c, r: sheet.paste(bleed(im, tint), (c * CELL, r * CELL))
    put(broad(11, MANGO, (.095, .135), (.24, .32)), MANGO[0], 0, 0); put(broad(23, FICUS, (.075, .105), (.4, .52), 40), FICUS[0], 1, 0)
    put(broad(31, ALMOND, (.12, .16), (.48, .6), 21, (6, 9), .66, .12, [(168, 70, 38), (186, 128, 48)], .34), ALMOND[0], 2, 0); put(fine(41, HEDGE), HEDGE[0], 3, 0)
    put(mast(53, MAST), MAST[0], 0, 1); put(pine(61, PINE), PINE[0], 1, 1); put(frond(71, PALM), PALM[0], 2, 1)
    sheet.save(sys.argv[1], quality=88, exact=True, method=6); a = np.asarray(sheet)[..., 3] > 107
    print('share of each cell that is leaf:', [[round(float(a[r * 512:(r + 1) * 512, c * 512:(c + 1) * 512].mean()), 2) for c in range(4)] for r in range(2)])
