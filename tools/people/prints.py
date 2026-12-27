"""Cloth patterns that repeat, and pictures for chests and backs. All drawn here; words and signs are invented.

A pattern is 256 x 256 with four channels: how much of colour B, how much of colour C, brightness (half = plain), unused.
`SIZE` says how many metres one repeat covers. A chest picture is the same without repeating."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import scipy.ndimage as nd

N = 256
SIZE, ALL, CHEST = {}, {}, {}


def pattern(size):
    def deco(f): ALL[f.__name__] = f; SIZE[f.__name__] = size; return f
    return deco


yy, xx = np.mgrid[0:N, 0:N]; u, v = (xx + .5) / N, (yy + .5) / N
rng = np.random.default_rng(3)


def pack(b=0, c=0, k=.5): return np.dstack([np.broadcast_to(np.asarray(a, float), (N, N)) for a in (b, c, k, 0)])
def soft(a, s=.6): return nd.gaussian_filter(np.asarray(a, float), s, mode='wrap')
def speck(s, seed=0): a = nd.gaussian_filter(np.random.default_rng(seed).normal(size=(N, N)), s, mode='wrap'); return a / a.std()


class Sheet:
    """Drawing with a repeat: everything is stamped at its neighbours too."""
    def __init__(s, k=3): s.k = k; s.im = Image.new('L', (N * k, N * k), 0); s.d = ImageDraw.Draw(s.im)
    def _all(s, f): [f(a * N * s.k, b * N * s.k) for a in (-1, 0, 1) for b in (-1, 0, 1)]
    def disc(s, x, y, r, c=255): q = s.k; s._all(lambda a, b: s.d.ellipse([a + (x - r) * q, b + (y - r) * q, a + (x + r) * q, b + (y + r) * q], fill=c)); return s
    def ring(s, x, y, r, w, c=255): q = s.k; s._all(lambda a, b: s.d.ellipse([a + (x - r) * q, b + (y - r) * q, a + (x + r) * q, b + (y + r) * q], outline=c, width=int(w * q))); return s
    def poly(s, P, c=255): q = s.k; s._all(lambda a, b: s.d.polygon([(a + p[0] * q, b + p[1] * q) for p in P], fill=c)); return s
    def line(s, P, w, c=255): q = s.k; s._all(lambda a, b: s.d.line([(a + p[0] * q, b + p[1] * q) for p in P], fill=c, width=int(w * q), joint='curve')); return s
    def petal(s, x, y, a, r0, r1, w, c=255): t = np.linspace(0, 1, 14); r = r0 + (r1 - r0) * t; o = w * np.sin(np.pi * t ** .8); ca, sa = np.cos(a), np.sin(a); P = [(x + ca * p - sa * q, y + sa * p + ca * q) for p, q in zip(np.r_[r, r[::-1]], np.r_[o, -o[::-1]])]; return s.poly(P, c)
    def get(s): return np.asarray(s.im.resize((N, N), Image.LANCZOS), float) / 255


# ---------------------------------------------------------------- everyday cloth
@pattern(.10)
def denim(): t = np.sin((u * 48 + v * 48) * 2 * np.pi); s = speck((9, .7), 4) * .05 + speck((.7, 9), 5) * .03; return pack(np.clip(.10 + .10 * t + s * 1.6, 0, 1), 0, .5 + s * .9 + .02 * t)


@pattern(.12)
def linen(): s = speck((14, .7), 6) * .045 + speck((.7, 14), 7) * .045; return pack(0, 0, .5 + s)


@pattern(.16)
def rugby(): return pack(soft((v * 2 % 1) < .5, 1), 0, .5)


@pattern(.09)
def stripes(): return pack(soft((v * 3 % 1) < .28, .8), 0, .5)


@pattern(.06)
def shirt_stripe(): return pack(soft((u * 6 % 1) < .30, .6), 0, .5)


@pattern(.10)
def pinstripe(): return pack(.55 * soft((u * 5 % 1) < .055, .5), 0, .5)


@pattern(.05)
def gingham(): a, b = (u * 2 % 1) < .5, (v * 2 % 1) < .5; return pack(soft(a * .5 + b * .5, .6), 0, .5)


@pattern(.16)
def plaid():
    a = soft(((u * 2 % 1) < .36), .7) * .55; b = soft(((v * 2 % 1) < .36), .7) * .55; c = soft((np.abs(u * 2 % 1 - .68) < .03), .6) * .8; d = soft((np.abs(v * 2 % 1 - .68) < .03), .6) * .8; return pack(np.clip(a + b, 0, 1), np.maximum(c, d) * .8, .5 + .02 * np.sin((u + v) * 2 * np.pi * 64))


@pattern(.09)
def windowpane(): return pack(.7 * np.maximum(soft(np.abs(u - .5) < .010, .5), soft(np.abs(v - .5) < .010, .5)), 0, .5)


@pattern(.07)
def dots(): s = Sheet(); [s.disc(x, y, 15) for x, y in ((64, 64), (192, 192))]; return pack(s.get(), 0, .5)


@pattern(.45)
def camouflage(): a = speck((16, 24), 11); b = speck((14, 20), 12); return pack(soft(a > .35, 1), soft((b > .75) & (a < .6), 1), .5 - .06 * soft(speck((15, 22), 13) > .9, 1))


@pattern(.50)
def tie_dye(): r = np.hypot(u - .5, v - .5); a = np.arctan2(v - .5, u - .5); w = .5 + .5 * np.sin(r * 60 + a * 3 + speck(9, 14) * 1.1); return pack(soft(w, 2.5) * smooth(.52, .42, r), soft(.5 + .5 * np.sin(r * 60 + a * 3 + 2.6 + speck(9, 15)), 2.5) ** 2 * smooth(.52, .42, r), .5)


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- Ankara and other African prints
@pattern(.22)
def wax_discs():
    b, c = Sheet(), Sheet()
    for x, y in ((64, 64), (192, 192)): [ (b if k % 2 else c).petal(x, y, k * np.pi / 8, 36, 62, 6) for k in range(16)]; b.disc(x, y, 31); b.disc(x, y, 25, 0); c.disc(x, y, 18); c.disc(x, y, 11, 0); b.disc(x, y, 8)
    [c.disc(i * 21.33 + 10, j * 21.33 + 10, 1.9) for i in range(12) for j in range(12) if min(np.hypot((i * 21.33 + 10 - x + 128) % 256 - 128, (j * 21.33 + 10 - y + 128) % 256 - 128) for x, y in ((64, 64), (192, 192))) > 68]; return pack(b.get(), c.get(), .5 + .02 * speck(2, 21))


@pattern(.26)
def wax_fans():
    b, c = Sheet(), Sheet()
    for j in range(4):
        for i in range(2): x, y = i * 128 + (64 if j % 2 else 0), j * 64 + 62; [ (b if k % 2 else c).petal(x, y, -np.pi + k * np.pi / 8, 12, 58, 6) for k in range(9)]; c.ring(x, y, 62, 2.4); b.disc(x, y, 9)
    return pack(b.get(), c.get(), .5 + .02 * speck(2, 22))


@pattern(.20)
def wax_zigzag():
    a = np.abs((u * 4 % 1) * 2 - 1) * .11; w = (v + a) * 4 % 1; b = soft((w > .05) & (w < .38), .8); c = soft((w > .52) & (w < .66), .8) + soft((w > .76) & (w < .84), .8); return pack(b, np.clip(c, 0, 1), .5 + .02 * speck(2, 23))


@pattern(.24)
def wax_diamonds():
    a, d = (u * 2 % 1) - .5, (v * 2 % 1) - .5; r = np.abs(a) + np.abs(d); b = soft((r < .46) & (r > .36), .8) + soft(r < .14, .8); c = soft((r < .30) & (r > .21), .8) + soft(r > .60, .8) * (np.sin(u * 2 * np.pi * 32) * np.sin(v * 2 * np.pi * 32) > .1); return pack(np.clip(b, 0, 1), np.clip(c, 0, 1), .5 + .02 * speck(2, 24))


@pattern(.30)
def wax_shells():
    b, c = Sheet(), Sheet(); r_ = np.random.default_rng(6)
    for k in range(9): x, y, a = r_.random() * 256, r_.random() * 256, r_.random() * 6.28; x, y = (k % 3) * 85.3 + 30 + r_.uniform(-12, 12), (k // 3) * 85.3 + 40 + r_.uniform(-12, 12); [b.petal(x, y, a + q, 6, 38 - abs(q) * 9, 5.5) for q in np.linspace(-1.1, 1.1, 7)]; c.disc(x, y, 8); c.ring(x, y, 12, 1.6)
    [c.disc(*(r_.random(2) * 256), 1.7) for _ in range(120)]; return pack(b.get(), c.get(), .5 + .02 * speck(2, 25))


@pattern(.24)
def wax_eyes():
    b, c = Sheet(), Sheet()
    for i in range(2):
        for j in range(3): x, y = i * 128 + (64 if j % 2 else 0) + 32, j * 85.33 + 42; b.petal(x, y, 0, -50, 50, 26); b.petal(x, y, 0, -38, 38, 18, 0); c.disc(x, y, 13); c.disc(x, y, 7, 0); b.disc(x, y, 4)
    return pack(b.get(), np.maximum(c.get(), soft((np.sin(v * 2 * np.pi * 24) > .82) * (b.get() < .05), .5) * .8), .5 + .02 * speck(2, 26))


@pattern(.34)
def adire_rings():
    b = np.zeros((N, N))
    for x, y, r in ((.25, .25, .21), (.75, .75, .21), (.75, .25, .13), (.25, .75, .13)): d = np.hypot((u - x + .5) % 1 - .5, (v - y + .5) % 1 - .5) + .006 * speck(5, 31); b = np.maximum(b, (.5 + .5 * np.sin(d * 150)) * smooth(r, r - .03, d) * .9)
    return pack(soft(b, 1.0), 0, .5 + .05 * speck(8, 32))


@pattern(.24)
def adire_grid(): a, d = u * 4 % 1, v * 4 % 1; g = np.minimum(np.minimum(a, 1 - a), np.minimum(d, 1 - d)); k = (np.floor(u * 4) + np.floor(v * 4)) % 2; dot = np.hypot(a - .5, d - .5); b = soft(g < .055, .9) + k * soft((dot < .24) & (dot > .15), .9) + (1 - k) * soft((np.abs(a - d) < .06) | (np.abs(a + d - 1) < .06), .9) * soft(g > .15, .9); return pack(np.clip(b + .06 * speck(2, 33), 0, 1) * .92, 0, .5 + .05 * speck(8, 34))


@pattern(.12)
def aso_oke(): w = u * 4 % 1; b = soft((w > .10) & (w < .30), .7); c = soft((w > .40) & (w < .46), .5) + soft((w > .54) & (w < .60), .5) + soft(((v * 12 % 1) < .3) & (w > .72) & (w < .92), .6) * .9; return pack(b, np.clip(c, 0, 1), .5 + .05 * np.sin(v * 2 * np.pi * 64))


@pattern(.10)
def lace():
    s = Sheet()
    for i in range(4):
        for j in range(4): x, y = i * 64 + (32 if j % 2 else 0), j * 64 + 32; [s.petal(x, y, k * np.pi / 3, 4, 24, 5) for k in range(6)]; s.disc(x, y, 4)
    a = s.get(); return pack(np.maximum(a, .35 * soft(np.sin(u * 2 * np.pi * 32) * np.sin(v * 2 * np.pi * 32) > .3, .5)), 0, .5 + .10 * (a - .3))


# ---------------------------------------------------------------- flowers and leaves
def flowers(count, r0, r1, leaf, seed):
    b, c = Sheet(), Sheet(); r_ = np.random.default_rng(seed); at = []
    for _ in range(900):
        if len(at) == count: break
        p = r_.random(2) * 256; r = r_.uniform(r0, r1)
        if all(np.hypot(*((p - q + 128) % 256 - 128)) > (r + s) * 1.12 for q, s in at): at.append((p, r))
    for (x, y), r in at:
        a = r_.random() * 6.28; [c.petal(x, y, a + k * 2.1 + .5, r * .7, r * 1.5, r * .22) for k in range(leaf)]; [b.petal(x, y, a + k * 2 * np.pi / 5, r * .12, r, r * .30) for k in range(5)]; [b.petal(x, y, a + k * 2 * np.pi / 5, r * .30, r * .8, r * .05, 90) for k in range(5)]; c.disc(x, y, r * .17)
    return pack(b.get(), c.get(), .5 + .02 * speck(2, seed))


@pattern(.32)
def floral(): return flowers(9, 26, 40, 3, 41)


@pattern(.20)
def floral_small(): return flowers(20, 13, 19, 1, 42)


@pattern(.40)
def leaves():
    b, c = Sheet(), Sheet(); r_ = np.random.default_rng(8)
    for k in range(10):
        x, y, a = (k % 4) * 64 + r_.uniform(0, 40), (k // 4) * 85 + r_.uniform(0, 50), r_.random() * 6.28; s = b if k % 3 else c
        for q in np.linspace(-1, 1, 9): px, py = x + np.cos(a) * q * 40, y + np.sin(a) * q * 40; [s.petal(px, py, a + e * .95, 2, 30 * (1.1 - abs(q) * .55), 4.2) for e in (1, -1)]
        s.line([(x - np.cos(a) * 46, y - np.sin(a) * 46), (x + np.cos(a) * 46, y + np.sin(a) * 46)], 2)
    return pack(b.get(), c.get(), .5 + .02 * speck(2, 43))


# ---------------------------------------------------------------- chests and backs
def font(size, bold=True, slab=False): return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/' + ('DejaVuSerif-Bold.ttf' if slab else 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'), size)


def words(lines, slab=False, second=None, box=None, arc=0):
    """Lines of (text, height share, channel)."""
    q = 4; W = N * q; im = [Image.new('L', (W, W), 0) for _ in range(2)]; y = 0; total = sum(h for _, h, _ in lines) * 1.12; y = (1 - total) / 2
    for t, h, ch in lines:
        size = int(h * W); f = font(size, True, slab); b = f.getbbox(t); w = b[2] - b[0]
        if w > W * .94: size = int(size * W * .94 / w); f = font(size, True, slab); b = f.getbbox(t); w = b[2] - b[0]
        ImageDraw.Draw(im[ch]).text(((W - w) / 2 - b[0], y * W + (h * W - (b[3] - b[1])) / 2 - b[1]), t, font=f, fill=255); y += h * 1.12
    a = [np.asarray(i.resize((N, N), Image.LANCZOS), float) / 255 for i in im]; return pack(a[0], a[1], .5)


def chest(f): CHEST[f.__name__] = f; return f


@chest
def lagoon(): return words([('LAGOON', .20, 0), ('SIDE', .20, 0), ('SINCE THE FIRST GATE', .06, 1)])
@chest
def seven(): return words([('07', .72, 0)], slab=True)
@chest
def ten(): return words([('10', .74, 0)])
@chest
def twenty_three(): return words([('23', .74, 0)], slab=True)
@chest
def loud(): return words([('LOUD', .24, 0), ('IS A', .10, 1), ('LANGUAGE', .16, 0)])
@chest
def no_light(): return words([('UP', .30, 0), ('LIGHT', .22, 1), ('gone again', .09, 0)])
@chest
def letter(): return words([('I', .80, 0)], slab=True)
@chest
def college(): return words([('IKORODU', .13, 0), ('CAMPUS', .20, 1), ('ATHLETICS', .10, 0)], slab=True)
@chest
def small_mark(): s = Sheet(4); s.disc(128, 128, 40); s.disc(128, 128, 28, 0); s.poly([(118, 128), (150, 108), (150, 148)]); return pack(s.get(), 0, .5)
@chest
def sunrise():
    s, c = Sheet(4), Sheet(4); s.disc(128, 120, 66); [s.poly([(40, y), (216, y), (216, y + h), (40, y + h)], 0) for y, h in ((122, 5), (134, 7), (148, 9), (164, 11))]; c.line([(30, 196), (90, 188), (150, 200), (226, 190)], 6); return pack(s.get(), c.get(), .5)
@chest
def flower(): s, c = Sheet(4), Sheet(4); [s.petal(128, 128, k * np.pi / 3, 12, 92, 26) for k in range(6)]; c.disc(128, 128, 22); return pack(s.get(), c.get(), .5)
@chest
def smile(): s = Sheet(4); s.disc(128, 128, 84); s.disc(100, 106, 9, 0); s.disc(156, 106, 9, 0); s.d.arc([78 * 4, 80 * 4, 178 * 4, 184 * 4], 20, 160, fill=0, width=30); return pack(s.get(), 0, .5)
@chest
def dept_physics(): return words([('PHYSICS', .16, 0), ('WITH', .07, 1), ('ELECTRONICS', .13, 0)])
@chest
def dept_marketing(): return words([('DEPT OF', .10, 1), ('MARKETING', .16, 0)])
@chest
def security(): return words([('SECURITY', .17, 0)])
@chest
def final_year(): return words([('FINAL', .22, 0), ('YEAR', .22, 0), ('WEEK', .10, 1)])


def everything():
    """All pictures one below the other, each as four grey tiles, and their names."""
    names = list(ALL) + list(CHEST); out = []
    for n in names: a = (np.clip((ALL.get(n) or CHEST[n])(), 0, 1) * 255).round().astype(np.uint8); out.append(np.block([[a[..., 0], a[..., 1]], [a[..., 2], a[..., 3]]]))
    return names, out


if __name__ == '__main__':  # a sheet to look at
    import sys
    names, _ = everything(); cols = 8; S = Image.new('RGB', (cols * 200, -(-len(names) // cols) * 200)); pal = [((236, 226, 205), (30, 74, 120), (224, 138, 30)), ((24, 58, 92), (236, 232, 220), (224, 138, 30)), ((160, 32, 44), (246, 214, 110), (24, 24, 28)), ((28, 96, 66), (244, 236, 214), (232, 120, 40))]
    for i, n in enumerate(names): a = np.clip((ALL.get(n) or CHEST[n])(), 0, 1); A, B, C = (np.array(c) / 255 for c in pal[i % 4]); im = A * (1 - a[..., :1]) + B * a[..., :1]; im = im * (1 - a[..., 1:2]) + C * a[..., 1:2]; im = np.clip(im * (a[..., 2:3] * 2), 0, 1); S.paste(Image.fromarray((im * 255).astype(np.uint8)).resize((196, 196)), ((i % cols) * 200, i // cols * 200))
    S.save(sys.argv[1], quality=90)
