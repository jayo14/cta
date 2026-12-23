#!/usr/bin/env python3
"""
Bakes the game's people from MakeHuman data (CC0 1.0).

Input: the `assets/` folder of the npm package `ara3d-data` (CC0-1.0; a repack of MakeHuman's own CC0 base mesh,
body-shape targets, skins, clothes, hair and shoes). The package is only read as data, nothing in it is run:

    mkdir -p /tmp/ara && curl -s https://registry.npmjs.org/ara3d-data/-/ara3d-data-1.4.0.tgz | tar xz -C /tmp/ara
    pip install numpy pillow meshoptimizer
    python3 tools/characters/build_characters.py /tmp/ara/package/assets apps/client/public/assets/characters [name ...]

Output: one GLB per person, 22 bones, metres, +Y up, facing +Z.
  - The player keeps one material per part with 1K textures and normal maps.
  - NPCs use low-poly bodies and one 1K atlas, so a person is one draw. A `_MASK` attribute (x = dyeable shirt,
    y = skin) lets the game recolour each clone without another texture.

The mesh is bound in MakeHuman's A-pose (undistorted shoulders) while the nodes rest in a T-pose, which is the
reference pose the animation retargeter expects.
"""
import ctypes, gzip, io, json, struct, sys, warnings
from pathlib import Path
import numpy as np
from PIL import Image

from rig import BI, BONES, align, axis_rot, write_glb

warnings.filterwarnings('ignore', category=UserWarning)  # Pillow's palette-transparency notice
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
ONLY = {a for a in sys.argv[3:] if not a.startswith('--')}


# ------------------------------------------------------------------ source data
def load_pack(rel):
    d = gzip.decompress((SRC / rel).read_bytes())
    assert d[:4] == b'MHP1', rel
    n = struct.unpack('<I', d[4:8])[0]
    head = json.loads(d[8:8 + n])
    # array offsets are relative to the end of the header, padded so typed arrays stay aligned
    start = 8 + n
    types = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2', 'Int16Array': '<i2'}
    arr = {}
    for a in head['arrays']:
        arr[a['name']] = np.frombuffer(d, types[a['type']], a['length'], start + a['offset'])
    return head['meta'], arr


BASE_META, BASE = load_pack('base.pack')
TMETA, T = load_pack('targets.pack')
CATALOG = json.loads((SRC / 'catalog.json').read_text())
NV = BASE_META['vertexCount']


def target(name):
    off, n, scale = TMETA['targets'][name]
    s = slice(off, off + n)
    out = np.zeros((NV, 3), np.float64)
    if not n: return out
    idx = T['idx'][s].astype(np.int64)
    assert idx.max() < NV, name
    for k, ax in enumerate('xyz'):
        v = (T[ax + 'lo'][s].astype(np.int64) | (T[ax + 'hi'][s].astype(np.int64) << 8))
        v = np.cumsum(v) & 0xffff
        v = np.where(v > 32767, v - 65536, v)
        out[idx, k] = v * scale
    if name == 'macrodetails/african-male-young': out[:2] = 0  # two nose-tip vertices are thrown 15 cm up in the source data
    return out


def lerp3(v, names):
    """MakeHuman's three-way macro sliders: 0..0.5 blends the first two, 0.5..1 the last two."""
    lo, mid, hi = max(0, 1 - 2 * v), 1 - abs(2 * v - 1), max(0, 2 * v - 1)
    return [(n, w) for n, w in zip(names, (lo, mid, hi)) if w > 1e-5]


def body_shape(gender, muscle, weight, height, extra):
    v = BASE['positions'].reshape(-1, 3).astype(np.float64).copy()
    g = gender
    v += target(f'macrodetails/african-{g}-young')
    for m, mw in lerp3(muscle, ('minmuscle', 'averagemuscle', 'maxmuscle')):
        for w, ww in lerp3(weight, ('minweight', 'averageweight', 'maxweight')):
            v += mw * ww * target(f'macrodetails/universal-{g}-young-{m}-{w}')
            h = height * 2 - 1
            if abs(h) > 1e-4:
                v += abs(h) * mw * ww * target(f'macrodetails/height/{g}-young-{m}-{w}-{"min" if h < 0 else "max"}height')
            v += 0.6 * mw * ww * target(f'macrodetails/proportions/{g}-young-{m}-{w}-idealproportions')
    # MakeHuman's neutral face reads as a scowl: lift the inner brows and the mouth corners a little
    for name, w in {'mouth-corner-puller': 0.3, 'eyebrows-left-inner-up': 0.35, 'eyebrows-right-inner-up': 0.35, **extra}.items():
        v += w * target(f'expression/units/african/{name}')
    return v


# ------------------------------------------------------------------ skeleton
SRC_BONES = BASE_META['bones']
SRC_I = {b['name']: i for i, b in enumerate(SRC_BONES)}


def collapse(name):
    """Which game bone a MakeHuman bone folds into."""
    side = '.L' if name.endswith('.L') else '.R' if name.endswith('.R') else ''
    n = name.split('.')[0]
    table = (('clavicle', 'shoulder'), ('shoulder', 'shoulder'), ('upperarm', 'upperarm'), ('lowerarm', 'forearm'),
             ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger', 'hand'), ('upperleg', 'thigh'), ('lowerleg', 'shin'),
             ('foot', 'foot'), ('toe', 'toe'))
    for k, t in table:
        if n.startswith(k) and side:
            return t + side
    if n in ('root', 'pelvis'): return 'hips'
    if n in ('spine05', 'spine04'): return 'spine1'
    if n in ('spine03', 'spine02'): return 'spine2'
    if n in ('spine01', 'breast'): return 'spine3'
    if n.startswith('neck'): return 'neck'
    return 'head'


REMAP = np.array([BI[collapse(b['name'])] for b in SRC_BONES])


def base_weights():
    W = np.zeros((NV, len(BONES)))
    off, bone, val = BASE['wOff'], BASE['wBone'], BASE['wVal']
    owner = np.repeat(np.arange(NV), np.diff(off).astype(int))
    np.add.at(W, (owner, REMAP[bone[:len(owner)]]), val[:len(owner)])
    s = W.sum(1, keepdims=True)
    W[s[:, 0] < 1e-6, 0] = 1
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)


BASE_W = base_weights()


def joint(v, name):
    return v[BASE_META['joints'][name]].mean(0)


def relax_hands(v):
    """Curl the fingers slightly: MakeHuman models them stiff and flat, which reads as a mannequin."""
    off, bone, val = BASE['wOff'], BASE['wBone'], BASE['wVal']
    owner = np.repeat(np.arange(NV), np.diff(off).astype(int))
    sums = np.zeros(NV); np.add.at(sums, owner, val[:len(owner)])
    out = v.copy()
    for s in 'LR':
        across = joint(v, f'finger2-1.{s}____head') - joint(v, f'finger5-1.{s}____head')
        thumb = joint(v, f'finger1-3.{s}____tail') - joint(v, f'finger2-1.{s}____head')
        for f, angs in ((2, (14, 22, 16)), (3, (20, 28, 20)), (4, (24, 32, 22)), (5, (27, 34, 24)), (1, (0, 8, 14))):
            d = joint(v, f'finger{f}-3.{s}____tail') - joint(v, f'finger{f}-1.{s}____head')
            palm = np.cross(across, d); palm *= np.sign(palm @ thumb) or 1
            ax = np.cross(d, palm)
            M, c0 = np.eye(3), None
            tr = np.zeros(3)
            for k, a in enumerate(angs, 1):
                nm = f'finger{f}-{k}.{s}'
                h = joint(v, nm + '____head')
                R = axis_rot(ax, np.radians(a))
                # chain: rotate about this joint in the already-curled frame
                nh = M @ h + tr
                M2 = M @ R; tr = nh - M2 @ h; M = M2
                sel = np.where(bone[:len(owner)] == SRC_I[nm])[0]
                vi = owner[sel]; w = (val[sel] / np.maximum(sums[vi], 1e-9))[:, None]
                np.add.at(out, vi, w * ((v[vi] @ M.T + tr) - v[vi]))
    return out


# ------------------------------------------------------------------ parts
class Part:
    """Polygons with positions, normals, weights and UVs, split at UV seams."""
    def __init__(s, name, pos, W, sizes, fv, fuv, uvs, tex, alpha='opaque', normal=None, rough=0.8, double=False):
        s.name, s.tex, s.alpha, s.normal_tex, s.rough, s.double = name, tex, alpha, normal, rough, double
        starts = np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(int)
        tv, tu = [], []
        for a, n in zip(starts, sizes):
            for k in range(1, n - 1):
                tv.append((fv[a], fv[a + k], fv[a + k + 1])); tu.append((fuv[a], fuv[a + k], fuv[a + k + 1]))
        tv, tu = np.array(tv, int).reshape(-1, 3), np.array(tu, int).reshape(-1, 3)
        ok = (tv[:, 0] != tv[:, 1]) & (tv[:, 1] != tv[:, 2]) & (tv[:, 0] != tv[:, 2])
        tv, tu = tv[ok], tu[ok]
        nrm = np.zeros_like(pos)
        fn = np.cross(pos[tv[:, 1]] - pos[tv[:, 0]], pos[tv[:, 2]] - pos[tv[:, 0]])
        for k in range(3): np.add.at(nrm, tv[:, k], fn)
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
        key = tv.reshape(-1).astype(np.int64) * 1000003 + tu.reshape(-1)
        _, first, inv = np.unique(key, return_index=True, return_inverse=True)
        vi, ui = tv.reshape(-1)[first], tu.reshape(-1)[first]
        s.pos, s.nrm, s.W, s.src = pos[vi], nrm[vi], W[vi], vi
        uv = uvs.reshape(-1, 2)[ui].astype(np.float64)
        s.uv = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)  # glTF: v runs down the image
        s.tri = inv.reshape(-1, 3)
        s.mask = np.zeros((len(vi), 2))

    def keep(s, tri_sel, name=None):
        import copy
        o = copy.copy(s)
        t = s.tri[tri_sel]
        used, inv = np.unique(t, return_inverse=True)
        o.tri = inv.reshape(-1, 3)
        for a in ('pos', 'nrm', 'W', 'uv', 'mask', 'src'): setattr(o, a, getattr(s, a)[used].copy())
        o.name = name or s.name
        return o


def fit(v, rel):
    """Fit a MakeHuman proxy (clothes, hair, low-poly body) to a morphed body: three weighted anchors plus an offset."""
    meta, a = load_pack(rel)
    refs, w, off = a['refs'].reshape(-1, 3), a['weights'].reshape(-1, 3), a['offsets'].reshape(-1, 3)
    sc = np.ones(3)
    for k, e in enumerate(meta['scale']):
        if e: sc[k] = abs(v[e[0], k] - v[e[1], k]) / e[2]
    pos = np.einsum('ijk,ij->ik', v[refs], w) + off * sc
    W = np.einsum('ijk,ij->ik', BASE_W[refs], np.maximum(w, 0))
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return meta, a, pos, W, refs


def image(name, mode='RGB'):
    return Image.open(SRC / 'textures' / name).convert(mode)


def item(kind, id_):
    return next(o for o in CATALOG[kind] if o['id'] == id_)


def crop_uv(part, size, pad=0.012):
    """Crop a part's textures to the UV area it uses, so texels go to what is visible."""
    u0, v0 = np.maximum(part.uv.min(0) - pad, 0); u1, v1 = np.minimum(part.uv.max(0) + pad, 1)
    def cut(im):
        W, H = im.size
        return im.crop((int(u0 * W), int(v0 * H), int(np.ceil(u1 * W)), int(np.ceil(v1 * H)))).resize(size, Image.LANCZOS)
    part.tex = cut(part.tex)
    if part.normal_tex is not None: part.normal_tex = cut(part.normal_tex)
    part.uv = (part.uv - [u0, v0]) / [u1 - u0, v1 - v0]
    return part


def tint_image(im, hexcol, gain=1.0):
    c = np.array([int(hexcol[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    a = np.asarray(im.convert('RGB')).astype(np.float64) / 255
    return Image.fromarray((np.clip(a * c * gain, 0, 1) * 255).astype(np.uint8))


# Outfit textures whose top (shirt) area carries a print: the plain "solid" dye copy replaces it above this v.
SHIRT_V = {'male_casualsuit04': 0.40, 'male_casualsuit02': 0.40, 'male_casualsuit06': 0.41,
           'female_casualsuit01': 0.41, 'female_casualsuit02': 0.39, 'female_sportsuit01': 0.41}


def outfit_part(v, id_, shirt, npc, trousers=None):
    it = item('outfits', id_)
    meta, a, pos, W, refs = fit(v, it['file'])
    m = it['material']
    tex = image(m['diffuse'])
    p = Part('cloth', pos, W, a['faceSizes'], a['faceVerts'], a['faceUVs'], a['uvs'], tex,
             normal=image(m['normal']) if m.get('normal') and not npc else None, rough=0.9, double=True)
    if id_ in SHIRT_V:
        im = np.asarray(tex).astype(np.float64) / 255
        solid = np.asarray(image(m['solid']).resize(tex.size)).astype(np.float64) / 255
        H, Wd = im.shape[:2]
        cut = int(SHIRT_V[id_] * H)
        # which image area is shirt: cut line, plus the sleeve islands beside the trousers
        shirt_px = np.zeros((H, Wd), bool); shirt_px[:cut] = True
        if id_ in ('female_casualsuit01', 'female_sportsuit01', 'female_casualsuit02'): shirt_px[cut:, int(0.735 * Wd):] = True
        lum = solid.mean(2); mean = np.median(lum[shirt_px])
        cloth = np.clip(solid / mean * 0.86, 0, 1)
        if not npc:
            c = np.array([int(shirt[i:i + 2], 16) for i in (1, 3, 5)]) / 255
            cloth = np.clip(cloth * c / 0.86, 0, 1)
        im[shirt_px] = cloth[shirt_px]
        # the hem overhangs the denim's edge: carry the denim into the flat background around it
        bgc = im[-3, 3]; bgpx = (np.abs(im - bgc).max(2) < 0.05) & ~shirt_px
        im[bgpx] = np.median(im[~shirt_px & ~bgpx], axis=0) * 0.8
        if trousers:
            c = np.array([int(trousers[i:i + 2], 16) for i in (1, 3, 5)]) / 255
            g = im.mean(2, keepdims=True); g = g / np.median(g[~shirt_px & (g[..., 0] < .75)])
            im[~shirt_px] = np.clip((g * 0.45 + 0.55) * c, 0, 1)[~shirt_px]
        p.tex = Image.fromarray((im * 255).astype(np.uint8))
        px = np.clip((p.uv * [Wd, H]).astype(int), 0, [Wd - 1, H - 1])
        p.mask[:, 0] = shirt_px[px[:, 1], px[:, 0]]
    return p, set(a['deleteVerts'].tolist())


def build(cfg):
    npc = cfg['npc']; g = cfg['gender']
    v = relax_hands(body_shape(g, cfg['muscle'], cfg['weight'], cfg['height'], cfg.get('shape', {})))
    hidden = set()
    parts = []
    cloth, d = outfit_part(v, cfg['outfit'], cfg.get('shirt', '#dddddd'), npc, cfg.get('trousers')); hidden |= d; parts.append(cloth)
    shoe = item('shoes', cfg['shoes']); meta, a, pos, W, refs = fit(v, shoe['file'])
    parts.append(Part('shoes', pos, W, a['faceSizes'], a['faceVerts'], a['faceUVs'], a['uvs'], image(shoe['material']['diffuse']), rough=0.7))
    hidden |= set(a['deleteVerts'].tolist())
    hem = cloth.pos[:, 1].min(); sole = parts[1].pos[:, 1].min()
    if hem - sole < 2.0:  # full-length trousers cover the shoe's collar, which would poke through the hem
        parts[1] = parts[1].keep(~(parts[1].pos[parts[1].tri][:, :, 1] > hem + 0.12).all(1))

    # body: the full mesh for the player, MakeHuman's low-poly one for NPCs; skin under clothes is dropped
    skin = image(cfg['skin'])
    if g == 'female': skin = tint_image(skin, '#dcf4ee')  # the source skin leans brick red
    if npc:
        meta, a, pos, W, refs = fit(v, f'proxies/body_{"male1591" if g == "male" else "female1605"}.pack')
        gone = np.isin(refs, list(hidden)).any(1)
        body = Part('skin', pos, W, a['faceSizes'], a['faceVerts'], a['faceUVs'], a['uvs'], skin, rough=0.62)
    else:
        n = len(BASE['faceVerts']) // 4
        body = Part('skin', v, BASE_W, np.full(n, 4), BASE['faceVerts'], BASE['faceUVs'], BASE['uvs'], skin, rough=0.6)
        gone = np.zeros(NV, bool); gone[list(hidden)] = True
    body.mask[:, 1] = 1
    vis = ~gone[body.src][body.tri].all(1)
    isHead = (body.W[:, BI['head']] + body.W[:, BI['neck']])[body.tri].mean(1) > 0.5
    # the neck/head UV island is separate from the limbs: split by island position, not weight, to avoid torn UVs
    isHead = body.uv[body.tri][:, :, 0].min(1) > 0.62
    lowHands = body.uv[body.tri][:, :, 1].mean(1) > 0.80
    isHead &= ~lowHands
    parts.append(body.keep(vis & isHead, 'skin_head')); parts.append(body.keep(vis & ~isHead, 'skin_limbs'))

    # eyes, brows, lashes, hair
    meta, a, pos, W, refs = fit(v, 'proxies/eyes_low-poly.pack')
    eyeTex = image('eyes_darkbrown.png', 'RGBA'); bg = Image.new('RGBA', eyeTex.size, (225, 215, 205, 255)); bg.alpha_composite(eyeTex)
    parts.append(Part('eyes', pos, W, a['faceSizes'], a['faceVerts'], a['faceUVs'], a['uvs'], bg.convert('RGB'), rough=0.2))
    def card(kind, id_, name, colour='#1a1310', gain=1.0):
        it = item(kind, id_); meta, a, pos, W, refs = fit(v, it['file'])
        src = image(it['material']['diffuse'], 'RGBA'); al = src.getchannel('A')
        rgb = tint_image(image(it['material'].get('dye', it['material']['diffuse'])).resize(src.size), colour, gain); rgb.putalpha(al)
        parts.append(Part(name, pos, W, a['faceSizes'], a['faceVerts'], a['faceUVs'], a['uvs'], rgb, alpha='mask', rough=0.75, double=True))
    card('eyebrows', cfg.get('brows', 'eyebrow001'), 'brows')
    if cfg.get('hair'): card('hair', cfg['hair'], 'hair', cfg.get('hairColour', '#2a201c'), 1.0)

    # ---- units: metres, feet on the floor, centred
    allp = np.concatenate([p.pos for p in parts])
    floor = allp[:, 1].min(); S = cfg['tall'] / (v[:13380, 1].max() - floor)
    J = np.array([joint(v, b[2]) for b in BONES])
    cx = np.array([J[0, 0], floor, J[0, 2]])
    for p in parts: p.pos = (p.pos - cx) * S
    J = (J - cx) * S
    if cfg.get('debug'): print(cfg['name'], 'height', cfg['tall'], 'hips', J[0])
    return parts, J


# x, y, w, h in the NPC atlas
SLOTS = {'skin_head': (0, 0, 432, 608), 'cloth': (432, 0, 592, 736), 'skin_limbs': (0, 608, 432, 288),
         'hair': (432, 736, 400, 288), 'shoes': (832, 736, 192, 192), 'eyes': (832, 928, 96, 96), 'brows': (928, 928, 96, 48)}


def simplify(p, tris):
    """Edge-collapse to about `tris` triangles, keeping UVs, normals and masks (meshoptimizer)."""
    from meshoptimizer._loader import lib
    if len(p.tri) <= tris: return p
    fp, up, sz = ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_uint), ctypes.c_size_t
    fn = lib.meshopt_simplifyWithAttributes  # the package's Python wrapper omits the argument types, so declare them here
    fn.restype = sz
    fn.argtypes = [up, up, sz, fp, sz, sz, fp, sz, fp, sz, ctypes.c_void_p, sz, ctypes.c_float, ctypes.c_uint, fp]
    src = np.ascontiguousarray(p.tri.reshape(-1), np.uint32); dst = np.zeros_like(src)
    pos = np.ascontiguousarray(p.pos, np.float32)
    att = np.ascontiguousarray(np.concatenate([p.nrm, p.uv * 2, p.mask], 1), np.float32)
    w = np.array([.35, .35, .35, 1, 1, .5, .5], np.float32)
    P = lambda x, t: x.ctypes.data_as(t)
    n = fn(P(dst, up), P(src, up), len(src), P(pos, fp), len(pos), 12, P(att, fp), 28, P(w, fp), 7, None, tris * 3, 0.05, 0, None)
    keep = p.keep(np.arange(len(p.tri)))
    keep.tri = dst[:n].reshape(-1, 3).astype(int)
    return keep.keep(np.arange(len(keep.tri)))


# Triangles per part for a crowd: silhouettes and faces keep theirs, shoes and layered hair give up most.
NPC_TRIS = {'cloth': 2600, 'shoes': 420, 'skin_head': 888, 'skin_limbs': 900, 'eyes': 60, 'brows': 60, 'hair': 1100}


def atlas(parts):
    parts = [simplify(p, NPC_TRIS[p.name]) for p in parts]
    A = Image.new('RGBA', (1024, 1024), (90, 70, 60, 255))
    if '--parts' in sys.argv: print({p.name: len(p.tri) for p in parts})
    out = parts[0]
    pos, nrm, W, uv, mask, tri, n = [], [], [], [], [], [], 0
    for p in parts:
        x, y, w, h = SLOTS[p.name]; crop_uv(p, (w, h))
        A.paste(p.tex.convert('RGBA'), (x, y))
        g = 1.5  # keep bilinear taps inside the slot
        uv.append(np.stack([(x + g + p.uv[:, 0] * (w - 2 * g)) / 1024, (y + g + p.uv[:, 1] * (h - 2 * g)) / 1024], 1))
        pos.append(p.pos); nrm.append(p.nrm); W.append(p.W); mask.append(p.mask); tri.append(p.tri + n); n += len(p.pos)
    out.name, out.tex, out.alpha, out.normal_tex, out.rough, out.double = 'person', A, 'mask', None, 0.8, True
    out.pos, out.nrm, out.W, out.uv, out.mask, out.tri = map(np.concatenate, (pos, nrm, W, uv, mask, tri))
    return [out]


M, F = 'skin_young_african_male.jpg', 'skin_young_african_female.jpg'
MEN = dict(gender='male', muscle=0.58, weight=0.46, height=0.5, tall=1.76, skin=M, shoes='shoes05')
WOMEN = dict(gender='female', muscle=0.48, weight=0.5, height=0.5, tall=1.66, skin=F, shoes='shoes05')
PEOPLE = [
    dict(MEN, name='protagonist/male', npc=False, muscle=0.66, outfit='male_casualsuit04', shirt='#e9e4d8', shoes='shoes05', tall=1.78),
    dict(WOMEN, name='protagonist/female', npc=False, outfit='female_casualsuit01', shirt='#d8b23c', hair='braid01', tall=1.68),
    dict(MEN, name='npc/man_Casual', npc=True, outfit='male_casualsuit04'),
    dict(MEN, name='npc/man_Casual2', npc=True, outfit='male_casualsuit06', trousers='#4b4a45'),
    dict(MEN, name='npc/man_Punk', npc=True, outfit='male_casualsuit03', shoes='shoes06'),
    dict(MEN, name='npc/man_Beach', npc=True, outfit='male_casualsuit04', trousers='#8a7a5c', shoes='shoes04', hair='afro01'),
    dict(MEN, name='npc/man_Farmer', npc=True, outfit='male_casualsuit06', trousers='#2b2f3a', shoes='shoes01'),
    dict(MEN, name='npc/man_Worker', npc=True, outfit='male_worksuit01', shoes='shoes01', skin='skin_middleage_african_male.jpg'),
    dict(MEN, name='npc/man_Suit', npc=True, outfit='male_elegantsuit01', shoes='shoes02', skin='skin_middleage_african_male.jpg'),
    dict(MEN, name='npc/man_Swat', npc=True, outfit='male_casualsuit04', trousers='#20242c', shoes='shoes01'),
    dict(WOMEN, name='npc/woman_Casual', npc=True, outfit='female_casualsuit01', hair='braid01'),
    dict(WOMEN, name='npc/woman_Punk', npc=True, outfit='female_casualsuit01', trousers='#30323a', hair='afro01'),
    dict(WOMEN, name='npc/woman_Adventurer', npc=True, outfit='female_casualsuit01', trousers='#1f2023', shoes='shoes06', hair='ponytail01'),
    dict(WOMEN, name='npc/woman_Formal', npc=True, outfit='female_elegantsuit01', shoes='shoes03', hair='bob01'),
    dict(WOMEN, name='npc/woman_Suit', npc=True, outfit='toigo_female_suit', shoes='shoes03', hair='bob02'),
    dict(WOMEN, name='npc/woman_Worker', npc=True, outfit='female_casualsuit01', trousers='#6b5a45', hair='toigo_blunt_bob', skin='skin_middleage_african_female.jpg'),
]

for cfg in PEOPLE:
    if ONLY and cfg['name'] not in ONLY: continue
    parts, J = build(cfg)
    if cfg['npc']: parts = atlas(parts)
    else:
        size = {'skin_head': (1024, 1024), 'skin_limbs': (1024, 512), 'cloth': (1024, 1024), 'hair': (1024, 1024), 'shoes': (512, 512), 'eyes': (256, 256), 'brows': (256, 128)}
        parts = [simplify(p, {'cloth': 7000, 'shoes': 2000, 'hair': 5000}.get(p.name, 99999)) for p in parts]
        for p in parts: crop_uv(p, size[p.name])
    write_glb(OUT / (cfg['name'] + '.glb'), parts, J)
