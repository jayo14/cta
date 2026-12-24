"""Build the game's surface and foliage textures from CC0 ambientCG photo sets.

    pip install numpy pillow
    python3 tools/textures/build_textures.py <dir of ambientCG _1K-JPG zips> apps/client/public/assets/textures

Zips needed (https://ambientcg.com, CC0): Grass004, Ground103, Asphalt031, Granite002A, PaintedPlaster017, Bark012,
LeafSet005, LeafSet023, Foliage001. Surfaces are written as <name>/{color,normal,roughness}.jpg; the foliage
cards are painted from the photographed leaves into foliage/{leaves,grass}.webp (alpha cut-outs).
"""
import io, json, math, random, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, out = Path(sys.argv[1]), Path(sys.argv[2])


def read(asset, kind, mode='RGB'):
    with zipfile.ZipFile(src / f'{asset}.zip') as z:
        n = next(n for n in z.namelist() if n.endswith(f'_{kind}.jpg'))
        return Image.open(io.BytesIO(z.read(n))).convert(mode)


def save(name, color, asset, quality=82):
    d = out / name; d.mkdir(parents=True, exist_ok=True)
    color.save(d / 'color.jpg', quality=quality)
    read(asset, 'NormalGL').resize((512, 512), Image.LANCZOS).save(d / 'normal.jpg', quality=84)
    read(asset, 'Roughness', 'L').resize((512, 512), Image.LANCZOS).save(d / 'roughness.jpg', quality=80)


def level(im, tint, gamma=1.0, keep=1.0):
    """Re-centre a photo on `tint` (sRGB 0-255), keeping `keep` of its own contrast and none of its cast."""
    a = np.asarray(im).astype(float); m = a.mean((0, 1))
    return Image.fromarray(np.clip(np.array(tint) * (1 + keep * (a / m - 1)) ** gamma, 0, 255).astype(np.uint8))


# ---- surfaces: photographs, shifted to the colours in the campus drone footage
save('grass', level(read('Grass004', 'Color'), (88, 104, 42), keep=0.9), 'Grass004')
save('soil', level(read('Ground103', 'Color'), (166, 112, 74), keep=1.1), 'Ground103')
save('asphalt', level(read('Asphalt031', 'Color'), (104, 100, 95), keep=1.0), 'Asphalt031')
save('paint', level(read('PaintedPlaster017', 'Color'), (236, 236, 234), keep=0.8), 'PaintedPlaster017')
save('bark', level(read('Bark012', 'Color'), (112, 98, 82), keep=1.0), 'Bark012')

# pink granite cladding, cut into 60 x 30 cm panels with pale joints (2 x 4 panels = 1.2 m a tile)
g = level(read('Granite002A', 'Color').resize((1024, 1024)), (176, 122, 100), keep=0.34)
a = np.asarray(g).astype(float); rnd = random.Random(4)
nrm = np.zeros((512, 512, 3), np.uint8); nrm[:] = (128, 128, 255); rough = np.full((512, 512), 70, np.uint8)
for r in range(4):
    for c in range(2):
        y, x = r * 256, c * 512
        a[y:y + 256, x:x + 512] *= rnd.uniform(0.86, 1.1) * np.array([1, rnd.uniform(.97, 1.03), rnd.uniform(.95, 1.03)])
for k in range(0, 1024, 256): a[k:k + 5] = (214, 196, 180); a[k + 5:k + 8] *= 0.7
for k in range(0, 1024, 512): a[:, k:k + 5] = (214, 196, 180); a[:, k + 5:k + 8] *= 0.7
for k in range(0, 512, 128): rough[k:k + 3] = 220; nrm[k + 2:k + 4] = (128, 90, 235)
for k in range(0, 512, 256): rough[:, k:k + 3] = 220; nrm[:, k + 2:k + 4] = (90, 128, 235)
d = out / 'granite'; d.mkdir(parents=True, exist_ok=True)
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(d / 'color.jpg', quality=84)
Image.fromarray(nrm).save(d / 'normal.jpg', quality=88); Image.fromarray(rough).save(d / 'roughness.jpg', quality=85)


# ---- foliage cards
def cutouts(asset, boxes):
    c, o = read(asset, 'Color'), read(asset, 'Opacity', 'L'); W, H = c.size
    out_ = []
    for b in boxes:
        b = [int(v * s) for v, s in zip(b, (W, H, W, H))]
        im = c.crop(b).convert('RGBA'); im.putalpha(o.crop(b)); bb = im.getchannel('A').point(lambda v: 255 * (v > 90)).getbbox()
        out_.append(im.crop(bb))
    return out_


def recolour(leaf, tint, shade):
    a = np.asarray(leaf).astype(float); m = a[..., :3][a[..., 3] > 128].mean(0)
    a[..., :3] = np.clip(np.array(tint) * (a[..., :3] / m) ** 0.8 * shade, 0, 255)
    return Image.fromarray(a.astype(np.uint8))


def stamp(card, leaf, x, y, length, angle, axis='y'):
    """Paste a leaf with its stalk at (x, y), `length` px long, pointing `angle` degrees clockwise from up."""
    w, h = leaf.size
    s = length / h; l = leaf.resize((max(2, int(w * s)), max(2, int(length))), Image.LANCZOS)
    pad = Image.new('RGBA', (2 * int(length) + 4,) * 2); pad.paste(l, (pad.width // 2 - l.width // 2, pad.height // 2 - l.height))
    r = pad.rotate(-angle, Image.BICUBIC); card.alpha_composite(r, (0, 0)) if False else paste(card, r, int(x - r.width / 2), int(y - r.height / 2))


def paste(card, im, x, y):
    tmp = Image.new('RGBA', card.size); tmp.paste(im, (x, y)); card.alpha_composite(tmp)


def bleed(im, tint):
    """Put leaf colour under the transparent pixels, so mip-maps don't pull in a dark or pale fringe."""
    a = np.asarray(im).copy(); rgb = Image.fromarray(a[..., :3]); al = a[..., 3:4] / 255.0
    base = np.array(tint, float) * 0.8
    for rad in (24, 8, 3):
        k = np.asarray(Image.fromarray((a[..., 3])).filter(ImageFilter.GaussianBlur(rad))).astype(float)[..., None] / 255
        pre = np.stack([np.asarray(Image.fromarray((a[..., i] * al[..., 0]).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))) for i in range(3)], -1).astype(float)
        near = pre / np.maximum(k, 1e-3); w = np.clip(k * 6, 0, 1); base = base * (1 - w) + np.clip(near, 0, 255) * w
    a[..., :3] = np.where(a[..., 3:4] > 100, a[..., :3], base).astype(np.uint8)
    a[..., 3] = np.where(a[..., 3] > 110, 255, a[..., 3])
    return Image.fromarray(a)


heart = [l.rotate(90, expand=True) for l in cutouts('LeafSet023', [(0, 0, .5, .33), (.5, 0, 1, .33), (0, .33, .5, .66), (.5, .33, 1, .66), (0, .66, .5, 1), (.5, .66, 1, 1)])]
lance = cutouts('LeafSet005', [(.44, .08, .7, .8), (.73, .05, 1, .84)])
blades = [b.crop(b.getchannel('A').getbbox()) for b in cutouts('Foliage001', [(i / 9 + .005, 0, (i + 1) / 9 - .005, 1) for i in range(6)])]
rnd = random.Random(21); N = 512
sheet = Image.new('RGBA', (N * 2, N * 2))

# (0,0) broad-leaved cluster: mango / almond, back leaves darker
c = Image.new('RGBA', (N, N))
for i in range(210):
    k = i / 210; a_, rr = rnd.uniform(0, 360), N * 0.40 * math.sqrt(rnd.random()); x, y = N / 2 + rr * math.cos(math.radians(a_)), N / 2 + rr * math.sin(math.radians(a_))
    tint = rnd.choice([(74, 104, 40), (62, 94, 38), (92, 118, 46), (54, 82, 36)])
    stamp(c, recolour(rnd.choice(lance), tint, 0.5 + 0.55 * k), x, y, rnd.uniform(52, 84), a_ + 90 + rnd.uniform(-50, 50))
sheet.paste(bleed(c, (70, 98, 40)), (0, 0))
# (1,0) fine, rounder cluster: ficus, hedges, shrubs
c = Image.new('RGBA', (N, N))
for i in range(430):
    k = i / 430; a_, rr = rnd.uniform(0, 360), N * 0.44 * math.sqrt(rnd.random()); x, y = N / 2 + rr * math.cos(math.radians(a_)), N / 2 + rr * math.sin(math.radians(a_))
    tint = rnd.choice([(84, 112, 42), (104, 128, 48), (66, 96, 40)])
    stamp(c, recolour(rnd.choice(heart), tint, 0.5 + 0.55 * k), x, y, rnd.uniform(26, 44), rnd.uniform(0, 360))
sheet.paste(bleed(c, (84, 110, 42)), (N, 0))
# (0,1) hanging mast-tree (Polyalthia) spray: long wavy leaves pointing down
c = Image.new('RGBA', (N, N))
for i in range(190):
    k = i / 190; x, y = rnd.uniform(.12, .88) * N, rnd.uniform(.04, .72) * N
    tint = rnd.choice([(58, 88, 40), (48, 76, 36), (76, 102, 46)])
    stamp(c, recolour(rnd.choice(lance), tint, 0.5 + 0.55 * k), x, y, rnd.uniform(80, 128), 180 + rnd.uniform(-26, 26))
sheet.paste(bleed(c, (56, 84, 40)), (0, N))
# (1,1) palm frond: rib runs left to right (u = 0 at the crown), leaflets both sides
c = Image.new('RGBA', (N, N))
for i in range(64):
    k = i / 63; x = 6 + k * (N - 50); L = N * 0.47 * math.sin(math.pi * min(1, .16 + k * .80)) ** .6
    for s in (-1, 1):
        tint = rnd.choice([(88, 112, 46), (74, 100, 42), (104, 122, 54)])
        b = recolour(rnd.choice(blades), tint, rnd.uniform(.75, 1.05)); b = b.resize((max(3, int(b.width * 1.6)), b.height))
        stamp(c, b, x, N / 2, L, (90 - s * 52) + rnd.uniform(-5, 5) if s > 0 else 142 + rnd.uniform(-5, 5))
ImageDraw.Draw(c).polygon([(0, N / 2 - 6), (N - 30, N / 2 - 1), (N - 30, N / 2 + 1), (0, N / 2 + 6)], fill=(122, 124, 66, 255))
sheet.paste(bleed(c, (84, 108, 46)), (N, N))
d = out / 'foliage'; d.mkdir(exist_ok=True); sheet.save(d / 'leaves.webp', quality=86, exact=True)

# grass tufts: 4 cards side by side
g = Image.new('RGBA', (1024, 256))
for t in range(4):
    c = Image.new('RGBA', (256, 256))
    for i in range(46):
        k = i / 46; x = 128 + rnd.gauss(0, 42); lean = (x - 128) * .32 + rnd.uniform(-16, 16)
        tint = rnd.choice([(104, 122, 50), (90, 108, 44), (128, 134, 62), (78, 100, 40)])
        b = recolour(rnd.choice(blades), tint, .62 + .45 * k); b = b.resize((max(3, int(b.width * 1.5)), b.height))
        stamp(c, b, min(232, max(24, x)), 255, rnd.uniform(90, 215), lean)
    g.paste(bleed(c, (96, 114, 46)), (t * 256, 0))
g.save(d / 'grass.webp', quality=86, exact=True)

idx = out / 'index.json'; I = json.loads(idx.read_text()) if idx.exists() else {}
for n in ('grass', 'soil', 'asphalt', 'paint', 'bark', 'granite'): I[n] = ['color', 'normal', 'roughness']
idx.write_text(json.dumps(I) + '\n')
