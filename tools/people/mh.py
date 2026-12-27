"""MakeHuman's CC0 body: base mesh, shape targets, joints and weights for the game's 22 bones.

The data is the `ara3d-data` npm package (see README.md). Its folder comes from the MH_DATA environment variable.
Lengths are decimetres in the source and metres everywhere here; feet stand on y = 0, the face looks along +Z, left is +X.
"""
import gzip, json, os, struct, sys
from functools import lru_cache
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'characters'))
from rig import BI, BONES, align, axis_rot  # noqa: E402

SRC = Path(os.environ.get('MH_DATA', 'ara/package/assets'))
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(v, float) - a) / (b - a), 0, 1))


def load_pack(rel):
    d = gzip.decompress((SRC / rel).read_bytes()); assert d[:4] == b'MHP1', rel
    n = struct.unpack('<I', d[4:8])[0]; head = json.loads(d[8:8 + n]); start = 8 + n
    types = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2', 'Int16Array': '<i2'}
    return head['meta'], {a['name']: np.frombuffer(d, types[a['type']], a['length'], start + a['offset']) for a in head['arrays']}


META, B = load_pack('base.pack')
TMETA, T = load_pack('targets.pack')
NV, BODY = META['vertexCount'], 13380  # vertices after BODY are helpers: joint cubes and cloth guides
QUADS = B['faceVerts'].reshape(-1, 4).astype(int); QUVS = B['faceUVs'].reshape(-1, 4).astype(int); UVS = B['uvs'].reshape(-1, 2).astype(float)


SHORT = {k.rsplit('/', 1)[1]: k for k in TMETA['targets'] if k.split('/')[0] not in ('macrodetails', 'breast') and '/asian/' not in k and '/caucasian/' not in k}


@lru_cache(None)
def target(name):
    """One shape target as offsets per vertex. Face and body details may leave out their folder ('nose-hump-incr')."""
    off, n, scale = TMETA['targets'][SHORT.get(name, name)]; s = slice(off, off + n); out = np.zeros((NV, 3))
    if n:
        idx = np.cumsum(T['idx'][s].astype(np.int64))  # stored as differences, like the offsets
        for k, ax in enumerate('xyz'):
            v = np.cumsum(T[ax + 'lo'][s].astype(np.int64) | (T[ax + 'hi'][s].astype(np.int64) << 8)) & 0xffff
            out[idx, k] = np.where(v > 32767, v - 65536, v) * scale
    out.flags.writeable = False
    return out


def _three(v, names):
    """MakeHuman's three-way sliders: 0..0.5 blends the first two, 0.5..1 the last two."""
    return [(n, w) for n, w in zip(names, (max(0, 1 - 2 * v), 1 - abs(2 * v - 1), max(0, 2 * v - 1))) if w > 1e-5]


def shape(gender, age='young', muscle=.5, weight=.5, height=.5, cup=.5, firm=.5, ideal=.6, extra=()):
    """Body and head of one person, still in MakeHuman's units and pose. `extra`: {target: weight}."""
    v = B['positions'].reshape(-1, 3).astype(float).copy(); g = gender
    # ages run young (25) to old (90): a number from 0 to 1 mixes the two
    a = {'young': 0., 'old': 1.}.get(age, age)
    for ag, aw in (('young', 1 - a), ('old', a)):
        if aw < 1e-5: continue
        v += aw * target(f'macrodetails/african-{g}-{ag}')
        for m, mw in _three(muscle, ('minmuscle', 'averagemuscle', 'maxmuscle')):
            for w, ww in _three(weight, ('minweight', 'averageweight', 'maxweight')):
                k = aw * mw * ww; v += k * target(f'macrodetails/universal-{g}-{ag}-{m}-{w}'); h = height * 2 - 1
                if abs(h) > 1e-4: v += abs(h) * k * target(f'macrodetails/height/{g}-{ag}-{m}-{w}-{"min" if h < 0 else "max"}height')
                v += ideal * k * target(f'macrodetails/proportions/{g}-{ag}-{m}-{w}-idealproportions')
                if g == 'female':
                    for c, cw in _three(cup, ('mincup', 'averagecup', 'maxcup')):
                        for f, fw in _three(firm, ('minfirmness', 'averagefirmness', 'maxfirmness')):
                            n = f'breast/female-{ag}-{m}-{w}-{c}-{f}'
                            if n in TMETA['targets']: v += k * cw * fw * target(n)
    for n, w in dict(extra).items(): v += w * target(n)
    return v


# ------------------------------------------------------------------ skeleton
def collapse(name):
    """Which game bone a MakeHuman bone folds into."""
    side = '.L' if name.endswith('.L') else '.R' if name.endswith('.R') else ''; n = name.split('.')[0]
    for k, t in (('clavicle', 'shoulder'), ('shoulder', 'shoulder'), ('upperarm', 'upperarm'), ('lowerarm', 'forearm'), ('wrist', 'hand'), ('metacarpal', 'hand'),
                 ('finger', 'hand'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'toe')):
        if n.startswith(k) and side: return t + side
    if n in ('root', 'pelvis'): return 'hips'
    for k, t in (('spine05', 'spine1'), ('spine04', 'spine1'), ('spine03', 'spine2'), ('spine02', 'spine2'), ('spine01', 'spine3'), ('breast', 'spine3')):
        if n == k: return t
    return 'neck' if n.startswith('neck') else 'head'


SRC_BONES = [b['name'] for b in META['bones']]
SRC_I = {n: i for i, n in enumerate(SRC_BONES)}
OWNER = np.repeat(np.arange(NV), np.diff(B['wOff']).astype(int))
FINE = np.zeros((NV, len(SRC_BONES))); np.add.at(FINE, (OWNER, B['wBone'][:len(OWNER)]), B['wVal'][:len(OWNER)])
FINE[FINE.sum(1) < 1e-6, SRC_I['root']] = 1; FINE /= FINE.sum(1, keepdims=True)
REMAP = np.array([BI[collapse(n)] for n in SRC_BONES])
W22 = np.zeros((NV, len(BONES)))
for i, r in enumerate(REMAP): W22[:, r] += FINE[:, i]


def joint(v, name): return v[META['joints'][name]].mean(0)
def joints(v): return np.array([joint(v, b[2]) for b in BONES])


def relax_hands(v):
    """Curl the fingers slightly: MakeHuman models them stiff and flat, which reads as a mannequin."""
    out = v.copy()
    for s in 'LR':
        across = joint(v, f'finger2-1.{s}____head') - joint(v, f'finger5-1.{s}____head'); thumb = joint(v, f'finger1-3.{s}____tail') - joint(v, f'finger2-1.{s}____head')
        for f, angs in ((2, (14, 22, 16)), (3, (20, 28, 20)), (4, (24, 32, 22)), (5, (27, 34, 24)), (1, (0, 8, 14))):
            d = joint(v, f'finger{f}-3.{s}____tail') - joint(v, f'finger{f}-1.{s}____head'); palm = np.cross(across, d); palm *= np.sign(palm @ thumb) or 1
            ax = np.cross(d, palm); M, tr = np.eye(3), np.zeros(3); flat = lambda q: (lambda w: w / np.linalg.norm(w))(q - palm * (q @ palm) / (palm @ palm)); mid = joint(v, f'finger3-3.{s}____tail') - joint(v, f'finger3-1.{s}____head')
            for k, a in enumerate(angs, 1):
                h = joint(v, f'finger{f}-{k}.{s}____head'); R = axis_rot(ax, np.radians(a))
                if k == 1 and f != 3:  # bring the spread fingers together
                    c = np.cross(flat(d), flat(mid)); R = axis_rot(c, np.arcsin(min(1, np.linalg.norm(c))) * (.38 if f == 1 else .72)) @ R
                nh = M @ h + tr; M = M @ R; tr = nh - M @ h
                w = FINE[:, SRC_I[f'finger{f}-{k}.{s}']]; vi = np.where(w > 0)[0]; out[vi] += w[vi, None] * ((v[vi] @ M.T + tr) - v[vi])
    return out


@lru_cache(None)
def fit_data(rel):
    meta, a = load_pack(rel)
    return meta, a, a['refs'].reshape(-1, 3).astype(int), a['weights'].reshape(-1, 3).astype(float), a['offsets'].reshape(-1, 3).astype(float)


def fit(v, rel):
    """Fit a MakeHuman proxy (eyes, brows, teeth) to a body: three weighted anchors plus an offset."""
    meta, a, refs, w, off = fit_data(rel); sc = np.ones(3)
    for k, e in enumerate(meta['scale']):
        if e: sc[k] = abs(v[e[0], k] - v[e[1], k]) / e[2]
    pos = np.einsum('ijk,ij->ik', v[refs], w) + off * sc
    W = np.einsum('ijk,ij->ik', W22[refs], np.maximum(w, 0)); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return pos, W, a


def tris(quads):
    t = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def normals(p, t):
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); n = np.zeros_like(p)
    for k in range(3): np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def edges(t): return np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
