#!/usr/bin/env python3
"""
Turns the owner's two protagonist sculpts (binary STL, 500,000 triangles each) into game characters.

    pip install numpy scipy pillow meshoptimizer xatlas
    python3 tools/characters/build_protagonists.py male path/to/male.stl out/male.glb
    python3 tools/characters/build_protagonists.py female path/to/female.stl out/female.glb

An STL is bare triangles: no skeleton, colours, materials or UVs. This script makes those:

  1. weld the triangles, stand the figure on the ground facing +Z, in metres
  2. split it into skin, hair, shirt, lower garment and shoes; borders settle into the sculpted hems and hairline
  3. cut the arms free where the sculpt fuses them to the waist, and the legs from the skirt's lining; close the holes
  4. simplify to a game mesh and unwrap it
  5. bake the sculpt's folds into a normal map, and paint skin, hair, eyes, brows and lips; clothes are left
     pale, with a mask of what is shirt, lower garment and shoe, so the game's wardrobe can colour them
  6. skin it to the game's 22 bones from the landmarks in FIGURES, plus spring bones for loose cloth and braids

FIGURES holds positions measured on these two sculpts. Another sculpt needs its own numbers.
"""
import ctypes, sys, time
from pathlib import Path
import numpy as np
import scipy.ndimage as nd
import scipy.sparse as sp
from PIL import Image
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

from rig import BI, BONES, write_glb

SKIN, HAIR, SHIRT, LOWER, SHOE = range(5)
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255

FIGURES = {
    'male': dict(
        height=1.78, front=lambda u: np.stack([u[:, 0], u[:, 2], -u[:, 1]], 1),
        joints=dict(hips=(0, .98, -.02), spine1=(0, 1.06, -.025), spine2=(0, 1.18, -.035), spine3=(0, 1.31, -.045), neck=(0, 1.49, -.025),
                    head=(0, 1.575, 0), shoulder=(.035, 1.435, -.03), upperarm=(.178, 1.405, -.045), forearm=(.226, 1.115, -.035),
                    hand=(.240, .885, .022), thigh=(.095, .93, -.015), shin=(.115, .505, -.005), foot=(.14, .095, -.05), toe=(.163, .03, .075)),
        armpit=1.21, crotch=.74, skirt=False,
        skin=rgb('6e4735'), lips=rgb('6b403a'), hair=rgb('17130f'), 
        loose=[('hem', 'hips', (0, 1.02, -.02))],
        eye=dict(inner=(.0172, 1.637), top=1.6396, bottom=1.6280, outer=(.0503, 1.6365)),
        brow=[(.0145, 1.6475), (.024, 1.6545), (.036, 1.6595), (.048, 1.660), (.0585, 1.655)], brow_w=.0034,
        mouth=dict(y=1.5648, half=.0355, top=1.5712, bottom=1.5478)),
    'female': dict(
        height=1.68, front=lambda u: np.stack([u[:, 1], u[:, 2], u[:, 0]], 1),
        joints=dict(hips=(0, .93, -.015), spine1=(0, 1.01, -.01), spine2=(0, 1.12, -.02), spine3=(0, 1.24, -.035), neck=(0, 1.405, -.03),
                    head=(0, 1.49, -.005), shoulder=(.033, 1.355, -.03), upperarm=(.158, 1.325, -.045), forearm=(.212, 1.055, -.03),
                    hand=(.240, .855, .012), thigh=(.09, .88, -.02), shin=(.088, .475, -.015), foot=(.093, .09, -.045), toe=(.105, .03, .07)),
        armpit=1.14, crotch=.72, skirt=True,
        skin=rgb('7d5240'), lips=rgb('7c4642'), hair=rgb('15110f'), 
        loose=[('hem', 'hips', (0, .98, -.01)), ('skirt_front', 'hips', (0, .88, -.02)), ('skirt_back', 'hips', (0, .88, -.02)), ('braids', 'head', (0, 1.535, -.07))],
        eye=dict(inner=(.0183, 1.558), top=1.5620, bottom=1.5512, outer=(.049, 1.5592)),
        brow=[(.0165, 1.5835), (.025, 1.5872), (.036, 1.589), (.047, 1.5868), (.0572, 1.580)], brow_w=.0022,
        mouth=dict(y=1.4925, half=.0265, top=1.4992, bottom=1.4778)),
}
# Female only: half-width of the body beside the arm at each height, i.e. where arm and clothes meet.
WAIST = ([.55, .68, .78, .85, .88, .92, .95, .98, 1.05, 1.10, 1.16], [.215, .213, .207, .206, .205, .195, .185, .175, .157, .147, .147])
ARM_CUT_TOP = 1.10

TRIS, SIZE = 26000, 2048
CLOTH = .85  # sRGB grey the clothes are painted, for the wardrobe to colour (Dye.ts divides it out)
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
T0 = time.time()
say = lambda *a: print(f'{time.time() - T0:5.1f}s', *a, flush=True)


# ------------------------------------------------------------------ mesh helpers
def normals(p, t):
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); n = np.zeros_like(p)
    for k in range(3): np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def edges(t): return np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)


def graph(e, w, n): return sp.coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()


def averaging(e, w, n):
    A = graph(e, w, n); return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1e-12)) @ A


def load(path, fig):
    d = np.fromfile(path, dtype=np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')]), offset=84)
    u, i = np.unique(np.round(d['v'].reshape(-1, 3), 6), axis=0, return_inverse=True)
    t = i.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    p = fig['front'](u.astype(np.float64)); p *= fig['height'] / p[:, 1].max()
    p[:, 0] -= (p[:, 0].min() + p[:, 0].max()) / 2; p[:, 2] -= np.median(p[p[:, 1] > .1 * fig['height']][:, 2])
    return p, t


# ------------------------------------------------------------------ 2. garments
def seeds(name, p):
    """Vertices that certainly belong to a region. Everything between them is decided by the creases."""
    x, y, z = p.T; ax = np.abs(x); s = np.full(len(p), -1)
    def S(r, m): s[m] = r
    if name == 'male':
        S(SKIN, (y < 1.19) & (y > .70) & ((y < .8) & (ax > .2) | (y >= .86) & (ax > .205)))
        S(SKIN, (y > 1.52) & (y < 1.695) & (z > .06)); S(SKIN, (y > 1.52) & (y < 1.56) & ((z > -.03) | (y < 1.545)))
        S(SKIN, (ax > .085) & (y > 1.58) & (y < 1.64) & (z < .03) & (z > -.02))
        S(HAIR, (y > 1.735) | (y > 1.60) & (z < -.06) | (y > 1.66) & (z < .02))
        S(SHIRT, (ax < .15) & (y > .88) & (y < 1.40)); S(SHIRT, (ax > .15) & (y > 1.27) & (y < 1.42))
        S(LOWER, (y < .82) & (y > .2) & (ax < .15)); S(SHOE, y < .05)
    else:
        w = np.interp(y, *WAIST)
        S(SHIRT, (ax < w - .012) & (y > .93) & (y < 1.33)); S(SHIRT, (ax > .13) & (y > 1.20) & (y < 1.33))
        S(SHIRT, (y > .888) & (y < 1) & (z > .04) & (ax < .17)); S(SHIRT, (y > .846 + 1.6 * ax * ax) & (y < .9) & (z > .05) & (ax < .15))
        leg = np.hypot(ax - .087, z + .012) < .080  # inside the skirt: legs, and the cloth round them
        S(LOWER, (y > .50) & (y < .58) & ~leg); S(SKIN, leg & (y < .54) & (y > .15))
        S(LOWER, (y < .80) & (y > .58) & (ax < .18)); S(LOWER, (y > .60) & (y < .85) & (z < -.02) & (ax < .212))
        S(LOWER, (y > .60) & (y < .85) & (z > .02) & (ax < w - .035))
        S(SKIN, (ax > w + .012) & (y > .86) & (y < 1.09)); S(SKIN, (ax > .222) & (y < .87) & (y > .66))
        S(SKIN, (y > 1.47) & (y < 1.60) & (z > .06)); S(SKIN, (y > 1.445) & (y < 1.47) & (z > 0))
        S(SKIN, (ax > .08) & (y > 1.51) & (y < 1.57) & (z < .02) & (z > -.02)); S(SKIN, (y > 1.42) & (y < 1.44) & (z > -.045) & (ax < .06))
        S(SKIN, (y < .50) & (y > .15)); S(SHOE, y < .045)
        S(HAIR, (y > 1.655) | (y > 1.52) & (z < -.055) | (y > 1.62) & (z < .01) | (y > 1.475) & (z < -.075) | (ax > .05) & (y > 1.625))
        S(HAIR, (y > 1.602) & (y < 1.62) & (ax > .066) & (z < .066) & (z > 0)); S(HAIR, (ax > .072) & (z < .05) & (z > .02) & (y > 1.596))
    return s


def regions(name, p, t, N):
    e = edges(t); s = seeds(name, p)
    bend = np.clip(1 - (N[e[:, 0]] * N[e[:, 1]]).sum(1), 0, .6)
    G = graph(e, np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1) * (1 + 400 * bend), len(p))
    lab = np.stack([dijkstra(G, indices=np.where(s == r)[0], min_only=True) for r in range(5)], 1).argmin(1)
    # even out the borders without pulling them off the creases
    A = averaging(e, 1 / (1 + 400 * bend), len(p)); P = np.eye(5)[lab]
    for _ in range(40): P = .35 * P + .65 * (A @ P)
    return P


# ------------------------------------------------------------------ 3. arms fused to the waist, legs to the skirt
def free_arms(p, t, P):
    lab = P.argmax(1); q = p[t]; c = q.mean(1); l = lab[t]
    near = (np.abs(c[:, 0]) > .13) & (c[:, 1] > .6) & (c[:, 1] < ARM_CUT_TOP)
    mixed = near & (l == SKIN).any(1) & ((l == SHIRT) | (l == LOWER)).any(1)
    hem = (np.abs(c[:, 0]) < .2) & (c[:, 1] < .66) & (l == SKIN).any(1) & (l == LOWER).any(1); mixed |= hem
    t = t[~mixed]
    # drop crumbs the cut leaves behind
    k, comp = connected_components(graph(edges(t), np.ones(len(edges(t))), len(p)), False); size = np.bincount(comp)
    t = t[size[comp[t[:, 0]]] > 400]
    # skin-coloured scraps left on the clothes where the arm was
    e = edges(t); s = e[(lab[e] == SKIN).all(1)]; k, comp = connected_components(graph(s, np.ones(len(s)), len(p)), False); size = np.bincount(comp)
    scrap = (lab == SKIN) & (size[comp] < 3000) & (p[:, 1] > .6) & (p[:, 1] < ARM_CUT_TOP); P = P.copy(); P[scrap] = np.where(p[scrap, 1:2] > .895, np.eye(5)[SHIRT], np.eye(5)[LOWER])
    # close every open loop with a fan
    d = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); have = set(map(tuple, d.tolist()))
    nxt = {}
    for a, b in d.tolist():
        if (b, a) not in have: nxt.setdefault(b, []).append(a)
    newp, newP, newt, loops = [], [], [], 0
    while nxt:
        a0 = next(iter(nxt)); loop = [a0]; a = a0
        while a in nxt:
            b = nxt[a].pop()
            if not nxt[a]: del nxt[a]
            if b == a0: break
            loop.append(b); a = b
        if len(loop) < 3: continue
        if p[loop, 1].mean() < .66 and (lab[loop] == SKIN).mean() > .5:  # a leg: carry it on up inside the skirt
            for step in range(4):
                q = p[loop] if step == 0 else np.array(newp[-len(loop):]); at = q.mean(0); up = at + (q - at) * .985 + [0, .045, 0]; up[:, 1] += (at[1] - q[:, 1]) * .5
                k0 = len(p) + len(newp); ring = list(range(k0, k0 + len(loop))); n = len(loop); newp += list(up); newP += [np.eye(5)[SKIN]] * n
                prev = loop if step == 0 else ring0
                for j in range(n): m = (j + 1) % n; newt += [(prev[j], prev[m], ring[m]), (prev[j], ring[m], ring[j])]
                ring0 = ring
            i = len(p) + len(newp); newp.append(up.mean(0)); newP.append(np.eye(5)[SKIN]); loops += 1
            newt += [(ring0[j], ring0[(j + 1) % n], i) for j in range(n)]; continue
        i = len(p) + len(newp); newp.append(p[loop].mean(0)); newP.append(P[loop].mean(0)); loops += 1
        newt += [(loop[j], loop[(j + 1) % len(loop)], i) for j in range(len(loop))]
    say(f'freed the arms: removed {mixed.sum()} triangles, capped {loops} holes')
    return np.vstack([p, newp]), np.vstack([t, np.array(newt, int).reshape(-1, 3)]), np.vstack([P, newP])


# ------------------------------------------------------------------ shading cues from the sculpt
def occlusion(p, t, N, arm, pit, rays=40):
    """How open each vertex is to the sky around it (voxel ray march). Arms and body do not shade each
    other below the armpit: that shadow would stay behind on the clothes when an arm moves."""
    vs = .005; lo = p.min(0) - 4 * vs; dim = np.ceil((p.max(0) - lo) / vs).astype(int) + 5
    shell = np.zeros(dim, bool)
    for w in np.random.default_rng(1).dirichlet((1, 1, 1), 14):
        i = ((np.einsum('k,nkj->nj', w, p[t]) - lo) / vs).astype(int); shell[tuple(i.T)] = True
    i = ((p - lo) / vs).astype(int); shell[tuple(i.T)] = True
    out = nd.label(~shell)[0]; solid = out != out[0, 0, 0]
    v = np.argwhere(solid); near = cKDTree(p).query((v + .5) * vs + lo, workers=-1)[1]; ofarm = np.zeros(dim, bool); ofarm[tuple(v.T)] = arm[near]
    apart = p[:, 1] < pit - .02
    k = np.arange(rays) + .5; ph = np.arccos(1 - 2 * k / rays); th = np.pi * (1 + 5 ** .5) * k
    D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1)
    hit = np.zeros(len(p)); tot = np.zeros(len(p))
    for d in D:
        c = N @ d; f = np.where(c > .1)[0]; blocked = np.zeros(len(f), bool)
        for s in (.014, .022, .032, .045, .06, .08, .105, .135, .17):
            q = ((p[f] + N[f] * .006 + d * s - lo) / vs).astype(int); ok = ((q >= 0) & (q < dim)).all(1)
            i = tuple(q[ok].T); fo = f[ok]
            blocked[ok] |= solid[i] & ((ofarm[i] == arm[fo]) | ~apart[fo] & (s < .04))
        hit[f] += c[f] * blocked; tot[f] += c[f]
    return 1 - hit / np.maximum(tot, 1e-6)


def cavity(p, t, N):
    e = edges(t); A = averaging(e, np.ones(len(e)), len(p)); q = p
    for _ in range(4): q = A @ q
    h = ((p - q) * N).sum(1); return np.clip(h / .0006, -1, 1)


# ------------------------------------------------------------------ 4. game mesh
def simplify(p, n, group, t, scale):
    """Vertices are split where shirt meets the rest, so meshoptimizer keeps that seam as a clean line."""
    from meshoptimizer._loader import lib
    key = t.reshape(-1).astype(np.int64) * 2 + np.repeat(group, 3)
    u, inv = np.unique(key, return_inverse=True); src = u // 2; g = u % 2
    fp, up, sz = ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_uint), ctypes.c_size_t
    fn = lib.meshopt_simplifyWithAttributes; fn.restype = sz
    fn.argtypes = [up, up, sz, fp, sz, sz, fp, sz, fp, sz, ctypes.c_void_p, sz, ctypes.c_float, ctypes.c_uint, fp]
    pos = np.ascontiguousarray(scale(p)[src], np.float32); att = np.ascontiguousarray(np.c_[n[src], g], np.float32)
    w = np.array([.3, .3, .3, 1], np.float32); idx = np.ascontiguousarray(inv, np.uint32); dst = np.zeros_like(idx)
    P = lambda a, ty: a.ctypes.data_as(ty)
    k = fn(P(dst, up), P(idx, up), len(idx), P(pos, fp), len(pos), 12, P(att, fp), 16, P(w, fp), 4, None, TRIS * 3, 1.0, 0, None)
    use, tri = np.unique(dst[:k], return_inverse=True)
    return src[use], g[use].astype(int), tri.reshape(-1, 3)


# ------------------------------------------------------------------ 6. skinning
def weights(fig, p, P, arm):
    J, x, y, z = {k: np.array(v) for k, v in fig['joints'].items()}, *p.T
    W = np.zeros((len(p), len(BONES))); ax = np.abs(x); side = np.where(x > 0, 0, 1); lab = P.argmax(1); m = np.array([1, 1, 1.0])
    q = np.stack([ax, y, z], 1); H = fig['height']
    def along(a, b): d = J[b] - J[a]; L = np.linalg.norm(d); return (q - J[a]) @ (d / L), L

    # torso, bottom to top
    def up(a, v, r): return smooth(-r, r, v - J[a][1])
    s1, s2, s3 = up('spine1', y, .06), up('spine2', y, .06), up('spine3', y, .07); nk = smooth(-.035, .035, (y - J['neck'][1]) - .35 * (z - J['neck'][2]))
    hd = smooth(-.025, .025, (y - J['head'][1] + .015) + .65 * z); hd = np.where(lab == HAIR, 1, hd)
    core = np.zeros((len(p), 6))
    for k, (a, b) in enumerate(((1, s1), (s1, s2), (s2, s3), (s3, nk), (nk, hd), (hd, 0))): core[:, k] = np.maximum(a - b, 0)
    core[:, 0] = 1 - s1; core /= core.sum(1, keepdims=True)

    # arms: the collar bone lifts the shoulder, then upper arm, forearm, hand
    top, pit = J['upperarm'][1] + .05, fig['armpit']; k = np.clip((y - pit) / (top - pit), 0, 1)
    edge = J['upperarm'][0] - .032 + .012 * k; r = .018 + .034 * k
    a_up = np.where(arm, 1, smooth(-1, 1, (ax - edge) / r) * smooth(pit - .035, pit + .015, y) * (y < J['neck'][1]))
    clav = smooth(.03, .11, ax) * smooth(pit + .05, J['shoulder'][1], y) * (1 - nk) * (1 - a_up) * .85
    s, L = along('upperarm', 'forearm'); fore = smooth(-.045, .045, s - L) * a_up
    s, L = along('forearm', 'hand'); hand = smooth(-.022, .028, s - L) * a_up

    # legs: a hip crease that rises outwards, and a soft split across cloth that spans both legs
    hip = J['thigh'][1]; line = fig['crotch'] + .02 + (hip + .03 - fig['crotch']) * np.clip(ax / .16, 0, 1)
    leg = 1 - smooth(-.075, .075, y - line); split = .085 if fig['skirt'] else .03
    skin_leg = (lab == SKIN) & (y < .78) | (lab == SHOE)
    right = smooth(-split, split, x); right = np.where(skin_leg | (y < .5), (x > 0) * 1.0, right)
    if fig['skirt']: leg = np.where(lab == LOWER, leg * (1 - .12 * smooth(.09, 0, ax)), leg)
    leg = np.where(lab == SHIRT, leg * .4, leg)  # a shirt hangs from the waist; it only half follows a lifted thigh
    right = np.where(lab == SHIRT, smooth(-.11, .11, x), right); leg = np.where(arm, 0, leg)
    s, L = along('thigh', 'shin'); knee = smooth(-.055, .055, s - L)
    if fig['skirt']: knee = np.where(lab == LOWER, knee * .15, knee)
    ank = 1 - smooth(-.03, .03, y - J['foot'][1] - .012 + .25 * np.clip(z - J['foot'][2] - .05, 0, 1)); toe = smooth(-.022, .022, z - J['toe'][2]) * ank

    body = (1 - a_up - clav) * (1 - leg); W[:, :6] = core * body[:, None]
    for i, b in enumerate('LR'):
        on = side == i; r_ = right if i == 0 else 1 - right
        W[:, BI[f'shoulder.{b}']] = clav * on; W[:, BI[f'upperarm.{b}']] = (a_up - fore) * on
        W[:, BI[f'forearm.{b}']] = np.maximum(fore - hand, 0) * on; W[:, BI[f'hand.{b}']] = hand * on
        g = leg * r_ * (1 - a_up - clav)
        W[:, BI[f'thigh.{b}']] = g * (1 - knee); W[:, BI[f'shin.{b}']] = g * knee * (1 - ank)
        W[:, BI[f'foot.{b}']] = g * knee * (ank - toe); W[:, BI[f'toe.{b}']] = g * knee * toe
    W = np.maximum(W, 0); return W / W.sum(1, keepdims=True)


def loosen(fig, p, P, W):
    """Give part of the loose cloth and the hanging braids to spring bones, which the game swings."""
    x, y, z = p.T; lab = P.argmax(1); out = np.hstack([W, np.zeros((len(p), len(fig['loose'])))])
    drape = smooth(.87, .72, y) * (lab == LOWER)  # front and back panels, which the leading and trailing leg push
    for k, (name, _, at) in enumerate(fig['loose']):
        w = {'hem': lambda: .55 * smooth(at[1] - .01, at[1] - .13, y) * (lab == SHIRT),
             'skirt_front': lambda: .82 * drape * smooth(-.06, .06, z - at[2]),
             'skirt_back': lambda: .82 * drape * smooth(.06, -.06, z - at[2]) / (1 - .82 * drape * smooth(-.06, .06, z - at[2])),
             'braids': lambda: .95 * smooth(at[1], at[1] - .05, y) * smooth(-.05, -.07, z) * (lab == HAIR)}[name]()
        out *= (1 - w)[:, None]; out[:, len(BONES) + k] = w; say(f'{name}: {(w > .05).sum()} vertices swing')
    return out


# ------------------------------------------------------------------ 5. textures
def noise3(q, freq, seed=0):
    """Value noise, -1..1."""
    g = np.random.default_rng(seed).uniform(-1, 1, (32, 32, 32)); f = q * freq; i = np.floor(f).astype(int); u = f - i; u = u * u * (3 - 2 * u); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (u[:, 0] if a else 1 - u[:, 0]) * (u[:, 1] if b else 1 - u[:, 1]) * (u[:, 2] if c else 1 - u[:, 2])
                r = r + w * g[(i[:, 0] + a) % 32, (i[:, 1] + b) % 32, (i[:, 2] + c) % 32]
    return r


def raster(uv, tri):
    """For every texel: its triangle and barycentric weights."""
    owner = np.full((SIZE, SIZE), -1); bary = np.zeros((SIZE, SIZE, 3), np.float32); px = uv * SIZE - .5
    for k, (a, b, c) in enumerate(px[tri]):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, SIZE - 1) + 1), np.arange(max(y0, 0), min(y1, SIZE - 1) + 1))
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        v = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        m = (v > -.02) & (w > -.02) & (v + w < 1.02); yy, xx = Y[m], X[m]
        owner[yy, xx] = k; bary[yy, xx] = np.stack([1 - v[m] - w[m], v[m], w[m]], 1)
    return owner, bary


def paint(fig, q, n, P, ao, cav, shirt):
    """Colour of each surface point (sRGB 0..1)."""
    x, y, z = q.T; ax = np.abs(x); col = np.zeros((len(q), 3)); mix = lambda c, k, w: c + (k - c) * w[:, None]
    P = P.copy(); P[:, SHIRT] = np.where(shirt, 9, -1)
    fine, mid, big = noise3(q, 900, 1), noise3(q, 160, 2), noise3(q, 22, 3)

    skin = fig['skin'] * (1 + .035 * mid + .045 * big + .02 * fine)[:, None]
    F = fig['mouth']; face = (z > .03) & (y > F['y'] - .08)
    # warmer cheeks, nose and ears; darker round the eyes; paler palms
    e = fig['eye']; ex = (e['inner'][0] + e['outer'][0]) / 2; ey = (e['top'] + e['bottom']) / 2
    skin = mix(skin, fig['skin'] * [1.08, .95, .92], .35 * np.exp(-(((ax - .048) / .02) ** 2 + ((y - ey + .035) / .02) ** 2)) * face)
    skin = mix(skin, fig['skin'] * [1.10, .95, .92], .5 * np.exp(-((ax / .016) ** 2 + ((y - ey + .035) / .014) ** 2)) * (z > .09))
    skin = mix(skin, fig['skin'] * .72, .5 * np.exp(-(((ax - ex) / .02) ** 2 + ((y - ey + .002) / .011) ** 2)) * face)
    hand = (y < fig['joints']['hand'][1]) & (ax > .15) & (y > .6); palm = smooth(.25, .8, -n[:, 0] * np.sign(x)) * hand
    skin = mix(skin, np.array([.66, .47, .38]), .55 * palm)

    def soft(v, r=.0006): return smooth(-r, r, v)
    # lips
    u = np.clip(ax / F['half'], 0, 1); lip = np.sqrt(np.maximum(1 - u ** 2.6, 0)); bow = 1 - .22 * np.exp(-(ax / .0035) ** 2)
    m_up = soft(F['y'] + (F['top'] - F['y']) * lip * bow - y, .0009) * soft(y - F['y'] + .0004); m_dn = soft(y - F['y'] + (F['y'] - F['bottom']) * lip, .0011) * soft(F['y'] - y + .0004)
    on = (z > .06) & (ax < F['half'])
    skin = mix(skin, fig['lips'] * .82, m_up * on * .85); skin = mix(skin, fig['lips'] * [1.08, 1.0, .98], m_dn * on * .8)
    skin = mix(skin, fig['lips'] * .30, np.exp(-((y - F['y']) / .0009) ** 2) * (ax < F['half'] * .97) * on * .85)
    # brows: short strokes along an arc
    bx, by = np.array(fig['brow']).T; arc = np.interp(ax, bx, by) if len(bx) < 4 else np.polyval(np.polyfit(bx, by, 3), ax)
    k = np.clip((ax - bx[0]) / (bx[-1] - bx[0]), 0, 1); wide = fig['brow_w'] * (.75 + .5 * k) * (1 - .75 * smooth(.6, 1, k))
    hairs = .72 + .28 * noise3(np.stack([ax * 1.0 + y * .7, y * .25, z * 0], 1), 1500, 5)
    brow = smooth(1.25, .55, np.abs(y - arc) / wide) * smooth(bx[0] - .002, bx[0] + .003, ax) * smooth(bx[-1] + .002, bx[-1] - .002, ax) * face * hairs
    skin = mix(skin, fig['hair'] * 1.25, brow * .9)
    # eyes
    ix, iy = e['inner']; ox, oy = e['outer']; k = np.clip((ax - ix) / (ox - ix), 0, 1); base = iy + (oy - iy) * k
    upper = base + (e['top'] - (iy + oy) / 2) * np.sin(np.pi * k ** .9) ** .75; lower = base + (e['bottom'] - (iy + oy) / 2) * np.sin(np.pi * k ** .95) ** .8
    inside = soft(upper - y, .0005) * soft(y - lower, .0005) * (ax > ix) * (ax < ox) * (z > .05)
    r = np.hypot(ax - ex, y - (ey + .0016)); white = np.array([.86, .82, .78]) * (1 - .35 * np.abs(k - .5) ** 1.5 * 2)[:, None]
    white = white * (.74 + .26 * smooth(0, .0035, upper - y))[:, None]  # shadow of the lid
    iris = mix(np.tile(np.array([.27, .15, .085]), (len(q), 1)), np.array([.07, .045, .035]), smooth(.0040, .0060, r) + 0 * r)
    ball = mix(white, iris, smooth(.0068, .0060, r)); ball = mix(ball, np.array([.012, .01, .01]), smooth(.0030, .0024, r))
    ball = mix(ball, np.array([1.0, 1.0, 1.0]), smooth(.0016, .0010, np.hypot(x - np.sign(x) * ex + .0018, y - ey - .0036)))
    skin = mix(skin, ball, inside)
    lash = np.exp(-((y - upper - .0002) / .0008) ** 2) * (ax > ix + .001) * (ax < ox + .0015) * (z > .05)
    skin = mix(skin, np.array([.03, .02, .02]), lash * .92)
    skin = mix(skin, fig['skin'] * .42, np.exp(-((y - lower) / .0007) ** 2) * (ax > ix) * (ax < ox) * (z > .05) * .7)

    hair = fig['hair'] * (1 + .30 * noise3(q, 520, 7) + .25 * mid)[:, None]
    shirt_c = np.full(3, CLOTH) * (1 + .012 * fine + .012 * big)[:, None]
    twill = np.sin((ax * .8 + y + z * .6) * 2 * np.pi / .0032)
    fade = smooth(.0, .9, cav) * .5 + .12 * big + .10 * np.exp(-((y - .62) / .13) ** 2) * smooth(.2, .9, n[:, 2])
    lower_c = np.full(3, CLOTH) * (1 + .03 * twill + .05 * fine + .16 * fade)[:, None]
    shoe = np.full(3, CLOTH) * (1 + .03 * mid)[:, None]
    # soft-edged regions; the hairline fades over a few millimetres like clipped stubble
    w = np.stack([P[:, k] for k in range(5)], 1); order = np.argsort(-w, 1); a, b = order[:, 0], order[:, 1]
    gap = w[np.arange(len(q)), a] - w[np.arange(len(q)), b]; layers = np.stack([skin, hair, shirt_c, lower_c, shoe], 1)
    ca, cb = layers[np.arange(len(q)), a], layers[np.arange(len(q)), b]
    scalp = ((a == HAIR) & (b == SKIN)) | ((a == SKIN) & (b == HAIR)); reach = np.where(scalp, .55 + .25 * noise3(q, 700, 9), .12)
    col = ca + (cb - ca) * (.5 * smooth(1, 0, gap / reach))[:, None]
    # contact shading: enough to seat the folds, not enough to fight the game's own light
    shade = (.50 + .50 * np.clip(ao * 1.25, 0, 1)) * (1 + .16 * np.clip(cav, -1, .6))
    lit = inside > .5; shade = np.where(lit, np.maximum(shade, 1), shade)
    # the armpit of a hanging arm is the deepest fold in the sculpt, and it opens when the arm lifts
    pit = (P[:, SHIRT] > 0) * np.exp(-((y - fig['armpit'] - .02) / .07) ** 2) * smooth(.09, .13, ax); shade = shade + (np.maximum(shade, .9) - shade) * pit
    # which wardrobe item each texel belongs to: red shirt, green lower garment, blue shoes; white marks the eyes
    own = 1 - .5 * smooth(1, 0, gap / .12); item = lambda r: np.where(a == r, own, np.where(b == r, 1 - own, 0))
    mask = np.stack([item(SHIRT), item(LOWER), item(SHOE)], 1); mask = np.where(inside[:, None] > .5, 1, mask)
    return np.clip(col * shade[:, None], 0, 1), mask


def bake(fig, hi, lo_p, lo_n, uv, tri, group):
    """`group` and hi's last entry: 1 for shirt, plus twice the number of the separate piece (body, each leg...) it is on."""
    tri_group = group[tri[:, 0]]
    owner, bary = raster(uv, tri); yy, xx = np.where(owner >= 0); k = owner[yy, xx]; b = bary[yy, xx][:, :, None]
    pos = (lo_p[tri[k]] * b).sum(1); n = (lo_n[tri[k]] * b).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True); g = tri_group[k]
    p, N, P, ao, cav, hg = hi; F = np.c_[N, P, ao, cav]; out = np.zeros((len(pos), F.shape[1]))
    for s in np.unique(g):  # shirt samples only shirt, a leg only that leg, and so on
        sel = np.where(g == s)[0]; ids = np.where(hg == s)[0]; ids = ids if len(ids) >= 6 else np.where(hg % 2 == s % 2)[0]; d, i = cKDTree(p[ids]).query(pos[sel], k=6, workers=-1); i = ids[i]
        w = np.maximum((N[i] * n[sel][:, None]).sum(2), .02) ** 2 / (d ** 2 + 2e-7); w /= w.sum(1, keepdims=True); out[sel] = np.einsum('ij,ijk->ik', w, F[i])
    hn = out[:, :3] / np.maximum(np.linalg.norm(out[:, :3], axis=1, keepdims=True), 1e-9)
    # fine relief the sculpt lacks: curls in the hair, weave in the cloth
    P5 = out[:, 3:8]; curl = np.where((P5.argmax(1) == HAIR) & (g % 2 == 0), 1, 0)
    grad = np.stack([noise3(pos + o, 330, 11) for o in np.eye(3) * .0008], 1) - noise3(pos, 330, 11)[:, None]; hn = hn - grad * curl[:, None] * 1.1
    hn /= np.maximum(np.linalg.norm(hn, axis=1, keepdims=True), 1e-9); hn = np.where(np.isfinite(hn), hn, n)
    # tangent frame as three.js derives it: along +u, and up the image
    q, t2 = lo_p[tri], uv[tri]; e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; d1, d2 = t2[:, 1] - t2[:, 0], t2[:, 2] - t2[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
    T = ((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det)[k]; B = -((e2 * d1[:, :1] - e1 * d2[:, :1]) / det)[k]
    T -= n * (T * n).sum(1, keepdims=True); T /= np.linalg.norm(T, axis=1, keepdims=True); B -= n * (B * n).sum(1, keepdims=True); B /= np.linalg.norm(B, axis=1, keepdims=True)
    nm = np.stack([(hn * T).sum(1), (hn * B).sum(1), np.maximum((hn * n).sum(1), .15)], 1); nm /= np.linalg.norm(nm, axis=1, keepdims=True)
    col, mask = paint(fig, pos, hn, P5, out[:, 8], out[:, 9], g % 2 == 1)
    near = nd.distance_transform_edt(owner < 0, return_distances=False, return_indices=True)  # bleed past the seams
    def image(v):
        im = np.zeros((SIZE, SIZE, 3)); im[yy, xx] = v; return Image.fromarray((im[tuple(near)] * 255 + .5).clip(0, 255).astype(np.uint8))
    say(f'baked {SIZE}px, {len(pos) / SIZE ** 2:.0%} of the atlas used')
    return image(col), image(nm * .5 + .5), image(mask).resize((SIZE // 2, SIZE // 2), Image.BOX)


class Part:
    alpha, double = 'opaque', False


def arm_skin(fig, p, P):
    """Forearms and hands: skin between the hip and the armpit that is not a leg inside a skirt."""
    x, y, z = p.T; leg = (np.hypot(np.abs(x) - .09, z + .015) < .115) & (y < .80) & any(n.startswith('skirt') for n, *_ in fig['loose'])
    return (P.argmax(1) == SKIN) & (y > .6) & (y < fig['armpit'] + .05) & ~leg


def main(name, stl, out):
    fig = FIGURES[name]; p, t = load(stl, fig); say(f'{name}: {len(p)} vertices, {len(t)} triangles')
    N = normals(p, t); P = regions(name, p, t, N); say('garments', dict(zip(('skin', 'hair', 'shirt', 'lower', 'shoe'), np.bincount(P.argmax(1)).tolist())))
    if fig['skirt']: p, t, P = free_arms(p, t, P); N = normals(p, t)
    lab = P.argmax(1); tg = (P[t][:, :, SHIRT].mean(1) > .45).astype(int)
    # take the saw-teeth out of the shirt's edge
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); eg = np.tile(tg, 3)
    ue, inv = np.unique(e, axis=0, return_inverse=True); tot = np.bincount(inv); shirt = np.bincount(inv, eg); be = ue[(shirt > 0) & (shirt < tot)]
    A = averaging(be, np.ones(len(be)), len(p)); rim = np.unique(be)
    for _ in range(12): p[rim] = .5 * p[rim] + .5 * (A @ p)[rim]
    N = normals(p, t); arm = arm_skin(fig, p, P); piece = connected_components(graph(edges(t), np.ones(len(edges(t))), len(p)), False)[1]
    ao, cav = occlusion(p, t, N, arm, fig['armpit']), cavity(p, t, N); say('occlusion')

    # the head and hands get more triangles and more texels than their size would earn them
    neck = fig['joints']['neck'][1]; piv = np.array([0, neck + .04, 0]); wrist = fig['joints']['hand'][1]
    def grow(f):
        return lambda q: piv + (q - piv) * (1 + (f - 1) * smooth(neck + .01, neck + .06, q[:, 1]))[:, None]
    src, g, tri = simplify(p, N, tg, t, grow(1.9)); lp, ln = p[src], N[src]; say(f'simplified to {len(tri)} triangles')
    import xatlas
    big = grow(2.3)(lp); hands = arm_skin(fig, lp, P[src]) & (lp[:, 1] < wrist + .08)
    at = np.stack([np.sign(lp[:, 0]) * fig['joints']['hand'][0], np.full(len(lp), wrist), np.full(len(lp), fig['joints']['hand'][2])], 1)
    big += (lp - at) * (.35 * smooth(wrist + .07, wrist - .02, lp[:, 1]) * hands)[:, None]
    atlas = xatlas.Atlas(); atlas.add_mesh(big.astype('f4'), tri.astype('u4'), ln.astype('f4'))
    co, po = xatlas.ChartOptions(), xatlas.PackOptions(); co.max_iterations = 3; co.normal_seam_weight = 1; po.resolution = SIZE; po.padding = 5; po.bilinear = True
    atlas.generate(co, po); vm, tri, uv = atlas[0]; tri = tri.astype(int); vm = vm.astype(int); uv = uv.astype(float) * [atlas.width / max(atlas.width, atlas.height), atlas.height / max(atlas.width, atlas.height)]
    lp, ln, g, src = lp[vm], ln[vm], g[vm], src[vm]; say(f'unwrapped: {atlas.chart_count} charts, {len(lp)} vertices')
    col, nm, mask = bake(fig, (p, N, P, ao, cav, (P[:, SHIRT] > .45) + 2 * piece), lp, ln, uv, tri, g + 2 * piece[src])

    # skin on the welded game mesh, relaxed so joints bend softly
    _, first, weld = np.unique(np.round(lp, 6), axis=0, return_index=True, return_inverse=True); weld = weld.ravel(); wp, wP = lp[first], P[src[first]]
    arm = arm_skin(fig, wp, wP)
    W = weights(fig, wp, wP, arm); e = edges(weld[tri]); e = e[e[:, 0] != e[:, 1]]; A = averaging(e, 1 / (np.linalg.norm(wp[e[:, 0]] - wp[e[:, 1]], axis=1) + .003), len(wp))
    for _ in range(5): W = .5 * W + .5 * (A @ W)
    W = loosen(fig, wp, wP, W)[weld]

    J = np.zeros((len(BONES), 3))
    for b, i in BI.items():
        n_, _, s = b.partition('.'); J[i] = np.array(fig['joints'][n_]) * ([-1, 1, 1] if s == 'R' else [1, 1, 1])
    parts = []
    for s, nme in ((1, 'cloth'), (0, 'skin_body')):  # outfits dye `cloth` and leave anything named skin alone
        q = tri[g[tri[:, 0]] == s]; use, inv = np.unique(q, return_inverse=True); o = Part(); o.name, o.tri = nme, inv.reshape(-1, 3)
        o.pos, o.nrm, o.uv, o.W, o.mask = lp[use], ln[use], uv[use], W[use], np.tile([1.0 * s, 0], (len(use), 1)); o.tex, o.normal_tex, o.mask_tex, o.rough = col, nm, mask, .82
        parts.append(o)
    write_glb(Path(out), parts, J, 'cta build_protagonists.py', "Sculpt generated with Meshy by the project owner", fig['loose'])
    say('done'); return col, nm


if __name__ == '__main__':
    c, n = main(*sys.argv[1:4])
    if '--maps' in sys.argv: c.save(sys.argv[3] + '.col.png'); n.save(sys.argv[3] + '.nrm.png')
