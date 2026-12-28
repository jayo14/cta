"""Writes the game's files: `python pack.py [parts of names]` -> apps/client/public/assets/people/.

One file per garment, hairstyle, shoe or accessory, one per body, and people.json with what the game needs to choose between them.
Every file is a gzipped header plus arrays (see `box`). Vertices are ordered so that the far mesh uses the first few, the middle one more, the near one all."""
import gzip, io, json, os, pickle, sys, time, traceback
from functools import lru_cache
from multiprocessing import get_context
from pathlib import Path
import numpy as np
import scipy.sparse as sp
from scipy.spatial import cKDTree
from PIL import Image
import body, faces, hers, leads, mh, scalp, skin
from bake import compact, simplify
from mh import BI, BODY, BONES, W22, smooth

OUT = Path(__file__).resolve().parents[2] / 'apps/client/public/assets/people'
EXTRA = [('hem', 'hips'), ('skirt_front', 'hips'), ('skirt_back', 'hips'), ('braids', 'head')]; NB = len(BONES) + len(EXTRA); XB = {n: len(BONES) + i for i, (n, _) in enumerate(EXTRA)}
MM = 1 / 10000  # positions are stored in tenths of a millimetre
DELTA = 1 / 2500  # shape changes in 0.4 mm steps, up to 5 cm


def box(path, meta, arrays):
    """Header length, JSON header with name, type, shape and place of each array, then the arrays."""
    h, blob = dict(meta, arrays={}), bytearray()
    for k, a in arrays.items():
        a = np.ascontiguousarray(a)
        if (k == 'n' or k.endswith('_n') or k == 'normals') and (a.reshape(-1, 3) == 0).all(1).any(): a = a.copy(); a.reshape(-1, 3)[(a.reshape(-1, 3) == 0).all(1)] = [0, 0, 127]  # a point that faces nowhere turns the whole picture black
        blob += b'\0' * (-len(blob) % 4); h['arrays'][k] = [a.dtype.str.lstrip('<|='), list(a.shape), len(blob)]; blob += a.tobytes()
    j = json.dumps(h, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4); d = gzip.compress(len(j).to_bytes(4, 'little') + j + bytes(blob), 9, mtime=0); path.write_bytes(d); return len(d)


def i16(a, k=1.0): return np.clip(np.round(np.asarray(a) * k), -32768, 32767).astype('<i2')
def i8(a, k=127.0): return np.clip(np.round(np.asarray(a) * k), -127, 127).astype('i1')
def u8(a, k=255.0): return np.clip(np.round(np.asarray(a) * k), 0, 255).astype('u1')


def grey(path, im, q):
    """Four channels as four grey tiles, so that nothing is lost to colour compression."""
    a = im; Image.fromarray(np.block([[a[..., 0], a[..., 1]], [a[..., 2], a[..., 3]]])).save(path, 'WEBP', quality=q, method=6); return path.stat().st_size


def half(im): h, w, c = im.shape; return im.reshape(h // 2, 2, w // 2, 2, c).mean((1, 3)).round().astype(np.uint8)


def skinning(W):
    top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w = w / w.sum(1, keepdims=True); b = np.round(w * 255).astype(int); b[:, 0] += 255 - b.sum(1); return np.where(b > 0, top, 0).astype('u1'), b.astype('u1')


def order(levels, n):
    """Vertices in use, far mesh first. Returns the old numbers in their new order, how many each level needs, and the renumbered triangles (near, middle, far)."""
    seen = np.zeros(n, bool); seq, count, out = [], [], []
    for t in levels[::-1]:
        used, _ = compact(t); new = used[~seen[used]]; seen[new] = True; seq.append(new); count.append(sum(map(len, seq)))
    o = np.concatenate(seq); r = np.full(n, -1); r[o] = np.arange(len(o))
    for t in levels: u, q = compact(t); out.append(r[u][q])
    return o, count[::-1], out


def index(tris): return {f't{i}': t.astype('<u2' if t.max() < 65536 else '<u4').ravel() for i, t in enumerate(tris)}


# ------------------------------------------------------------------ following the body
@lru_cache(None)
def form(g):
    """What clothes copy their movement from: the tailor's form, its weights and how it changes with each build."""
    _, p = body.collider(g); D = {a: body.dress_form(body.figure(g, a)) - p for a in body.AXES[g]}; return p, W22[:BODY], D


PARTS = {'arm.L': ('upperarm.L', 'forearm.L', 'shoulder.L', 'spine3', 'hand.L'), 'arm.R': ('upperarm.R', 'forearm.R', 'shoulder.R', 'spine3', 'hand.R')}


def graph(t, weld):
    w = weld[t]; e = np.unique(np.sort(np.concatenate([w[:, [0, 1]], w[:, [1, 2]], w[:, [2, 0]]]), 1), axis=0); e = e[e[:, 0] != e[:, 1]]; n = weld.max() + 1; A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); d = np.maximum(np.asarray(A.sum(1)).ravel(), 1); return sp.diags(1 / d) @ A


def follow(g, x, tri, weld, piece, names, slot, rounds=24):
    """Bone weights and build changes for cloth, from the nearest skin, smoothed along the cloth."""
    p, W, D = form(g); n = len(x); arm = [k for k, m in enumerate(names) if m.startswith('sleeve')]; W0 = np.zeros((n, len(BONES))); D0 = {a: np.zeros((n, 3)) for a in D}; big = W.argmax(1); isarm = np.isin(big, [BI[b] for b in ('upperarm.L', 'forearm.L', 'hand.L', 'upperarm.R', 'forearm.R', 'hand.R')]); ishand = np.isin(big, [BI['hand.L'], BI['hand.R']]); isleg = np.isin(big, [BI[b] for b in ('thigh.L', 'shin.L', 'foot.L', 'toe.L', 'thigh.R', 'shin.R', 'foot.R', 'toe.R')]); ishead = big == BI['head']; side = np.sign(p[:, 0]); far = (big == BI['forearm.L']) | (big == BI['forearm.R']) | ishand
    head = slot in ('veil',); legs = slot in ('bottom',) and not any(m.startswith('skirt') for m in names)
    groups = [(np.isin(piece, [k]), (isarm & ~ishand | (W[:, [BI['shoulder.L'], BI['shoulder.R']]].sum(1) > .2)) & (side == (1 if names[k].endswith('L') else -1))) for k in arm] + [(~np.isin(piece, arm), ~far & ~(ishead & (not head and slot != 'rain')) & ~(isarm & (np.abs(p[:, 0]) > np.abs(p[isarm, 0]).min() + .10)))]
    if legs: groups = [(np.array([names[k][-1] == s for k in range(len(names))])[piece], ~isarm & ((side == q) | (np.abs(p[:, 0]) < .012))) for s, q in (('L', 1), ('R', -1))] + [(np.array([names[k][-1] not in 'LR' for k in range(len(names))])[piece], ~isarm)]
    for m, ok in groups:
        if not m.any(): continue
        i = np.where(ok)[0]; d, j = cKDTree(p[i]).query(x[m], k=14); w = 1 / (d + .006) ** 2; w /= w.sum(1, keepdims=True); W0[m] = (W[i][j] * w[..., None]).sum(1)
        for a in D: D0[a][m] = (D[a][i][j] * w[..., None]).sum(1)
    k = weld.max() + 1; c = np.bincount(weld, minlength=k)[:, None]; A = graph(tri, weld); mean = lambda v: (lambda o: (np.add.at(o, weld, v), o / np.maximum(c, 1))[1])(np.zeros((k, v.shape[1]))); w_ = mean(W0); d_ = {a: mean(D0[a]) for a in D}
    for _ in range(rounds): w_ = w_ * .4 + (A @ w_) * .6; d_ = {a: v * .4 + (A @ v) * .6 for a, v in d_.items()}
    w_ = w_[weld]
    for q in 'LR': m = np.isin(piece, arm); w_[m, BI[f'forearm.{q}']] += w_[m, BI[f'hand.{q}']]; w_[m, BI[f'hand.{q}']] = 0  # a cuff goes with the arm, however the hand bends
    return w_, {a: v[weld] for a, v in d_.items()}


def cuffs(g, x, K, m):
    """Long narrow sleeves end at the wrist and close round it; in the bend of a real hand anything longer stands off like a bell."""
    x = x.copy(); J = body.pose(g).J
    for q in 'LR':
        i = np.where(np.isin(K['piece'], [k for k, n in enumerate(K['names']) if n == 'sleeve' + q]))[0]
        if not len(i) or m.get('robe') or m.get('whole'): continue
        a, b = J[BI[f'forearm.{q}']], J[BI[f'hand.{q}']]; L = np.linalg.norm(b - a); d = (b - a) / L; r = x[i] - a; t = r @ d / L; o = r - (t * L)[:, None] * d; far = np.linalg.norm(o, axis=1); on = (t > .72) & (far < .14)
        if (t[on].max() if on.any() else 0) < .95: continue
        c = o[on & (t > .85)].mean(0); near = np.linalg.norm(o - c, axis=1); wide = np.percentile(near[on & (t < .9)], 60) if (on & (t < .9)).any() else .04
        if wide > .062: continue  # a wide sleeve is meant to be
        most = (.036 if g == 'male' else .031) + (.004 if m['slot'] in ('jacket', 'rain') else 0); k = smooth(.80, .98, t) * on; lim = np.maximum(wide, most) * (1 - k) + most * k; f = np.where(near > lim, lim / np.maximum(near, 1e-6), 1); f = 1 + (f - 1) * k; tt = np.where(t > 1.0, 1.0 + (t - 1.0) * .30, t); x[i] = np.where(on[:, None], a + (tt * L)[:, None] * d + c * (1 - k * .5)[:, None] + (o - c) * f[:, None], x[i])
    return x


def loosen(g, x, W, slot, names, meta, low, hip):
    """Hands part of the weight to the bones the game swings: hems, and the front and back of skirts."""
    W = np.hstack([W, np.zeros((len(W), len(EXTRA)))]); y, z = x[:, 1], x[:, 2]; z0 = body.pose(g).J[BI['hips'], 2]
    def give(n, w): W[:] = W * (1 - w)[:, None]; W[:, XB[n]] = w
    long_ = low < hip - .22 and (slot in ('dress', 'rain', 'over', 'neck') or any(m.startswith('skirt') for m in names) or slot == 'top')
    if long_: d = smooth(hip - .02, hip - .17, y); f = .82 * d * smooth(-.06, .06, z - z0); give('skirt_front', f); give('skirt_back', .82 * d * smooth(.06, -.06, z - z0) / (1 - f))
    elif slot in ('top', 'jacket') and not meta.get('tuck') and low < hip + .08: give('hem', .5 * smooth(low + .13, low + .01, y))
    return W


@lru_cache(None)
def people(g):
    """The body's vertices as the game has them: numbers of MakeHuman's vertices, split along seams."""
    s = skin.build(); zone = skin.zones(g); keep = np.zeros(BODY, bool); keep[skin.Q[zone[0] | zone[1] | zone[2]]] = True; t = s.tri[keep[s.src[s.tri]].all(1)]; m = np.zeros(len(skin.Q), bool); m[zone[0] | zone[1] | zone[2]] = True; ok = set(map(tuple, np.sort(mh.tris(skin.Q[m]), 1))); t = t[[tuple(k) in ok for k in np.sort(s.src[t], 1)]]; return s, t


def covered(g, x, tri, slot, meta, names):
    """Which skin (by MakeHuman's numbers) can never be seen under this garment."""
    p = body.figure(g)[:BODY]; n = mh.normals(p, body.TRI); a, b, c = x[tri[:, 0]], x[tri[:, 1]], x[tri[:, 2]]; cloud = cKDTree(np.concatenate([x[np.unique(tri)], (a + b + c) / 3])); best = np.full(BODY, 9.0)
    for t in np.r_[-.004, np.arange(.004, .125, .008)]: best = np.minimum(best, cloud.query(p + n * t, distance_upper_bound=.05)[0])
    hid = best < .0085; low = x[np.unique(tri), 1].min(); hip = body.pose(g).J[BI['thigh.L'], 1]
    if any(m.startswith('skirt') for m in names) or meta.get('robe') or meta.get('whole') or slot in ('dress', 'rain'): W = W22[:BODY]; hid |= (W[:, [BI[b] for b in ('thigh.L', 'thigh.R', 'shin.L', 'shin.R')]].sum(1) > .5) & (p[:, 1] > low + .11) & (p[:, 1] < hip)
    edge = ~hid
    if edge.any() and hid.any(): d, _ = cKDTree(p[edge]).query(p[hid]); i = np.where(hid)[0]; hid[i[d < .030]] = False
    return hid


# ------------------------------------------------------------------ the files
def garment(name):
    K = pickle.loads((body.CACHE / 'garments' / f'{name}.pkl').read_bytes()); m = K['meta']; g, slot = m['sex'], m['slot']; x, tri, names = K['x'], K['tri'], K['names']; J = body.pose(g).J; hip = J[BI['thigh.L'], 1]; low = float(x[np.unique(tri), 1].min()); high = float(x[np.unique(tri), 1].max())
    x = cuffs(g, x, K, m); x = hers.refit(x, 'veil') if g == 'female' and slot == 'veil' else x
    W, D = follow(g, x, tri, K['weld'], K['piece'], names, slot, 40 if m.get('robe') or slot in ('dress', 'rain') else 24); W = loosen(g, x, W, slot, names, m, low, hip); o, count, T = order(K['low'], len(x)); sdf, _ = body.collider(g)
    import drape; d, nn = drape.fields(sdf.d.astype(np.float64), sdf.o, sdf.h, x.astype(float)); tight = np.where((d < .30)[:, None], -nn * np.clip(d - .0055, 0, .05)[:, None], 0); w = np.bincount(K['weld']); v = np.zeros((len(w), 3)); np.add.at(v, K['weld'], tight); v /= w[:, None]; A = graph(tri, K['weld'])
    for _ in range(6): v = v * .5 + (A @ v) * .5
    tight = v[K['weld']]; s, t = people(g); hid = covered(g, x, tri, slot, m, names)[s.src]; J4, W4 = skinning(W[o]); at = {}
    # where chest and back pictures go: the middle and size on the cloth's own flat coordinates, and which piece they belong to
    part = np.zeros(len(x), int)
    for i, key in enumerate(('print', 'back_print')):
        if key in m: pc, px, py, size = m[key]; ids = [k for k, n_ in enumerate(names) if n_ == pc or n_[:-1] == pc]; part[np.isin(K['piece'], ids)] = i + 1; at[key] = [px, py, size]
    sleeves = np.isin(K['piece'], [k for k, n_ in enumerate(names) if n_.startswith('sleeve')]); part = part + 4 * sleeves
    if g == 'female' and x[:, 1].max() > 1.5: x = hers.lower(x)
    a = dict(p=i16(x[o], 1 / MM), n=i8(K['n'][o]), uv=i16(K['atlas'][o], 8192), cloth=i16(K['uv'][o], 1000), j=J4, w=W4, tight=i8(tight[o], 1 / DELTA), part=part[o].astype('u1'), hides=np.packbits(hid, bitorder='little'), **{f'd_{k}': i8(v_[o], 1 / DELTA) for k, v_ in D.items()}, **index(T))
    size = box(OUT / f'{name}.bin', dict(count=count, tris=[len(q) for q in T], axes=list(D)), a); size += grey(OUT / f'{name}.webp', K['tex'], 80)
    keep = {k: v_ for k, v_ in m.items() if k in ('slot', 'sex', 'tuck', 'waist', 'belt', 'whole', 'robe', 'tie', 'hood', 'shine', 'thin', 'hair', 'tail')}; return dict(keep, low=round(low, 3), high=round(high, 3), sleeve=bool(sleeves.any()), **({'print': at} if at else {})), size


@lru_cache(None)
def levels(g):
    """The body's three meshes, their vertices in order, and which of those the face moves."""
    f = body.CACHE / f'levels-{g}.pkl'
    if f.exists(): return pickle.loads(f.read_bytes())
    s, tri = people(g); fig = body.figure(g); x = fig[:BODY][s.src]; n = mh.normals(fig[:BODY], body.TRI)[s.src]; mv = np.concatenate([(faces.head(g, 0, k) - faces.head(g, 0))[:BODY][s.src] for k in faces.MOVES], 1); near = np.exp(-np.minimum(np.minimum(s.lid, s.lip), 12) / 5); head = tri[s.chart[tri[:, 0]] == 0]; limb = tri[s.chart[tri[:, 0]] == 1]; at = np.c_[n, mv * 6, near]; wt = [.010] * 3 + [.05] * 9 + [.002]
    lv = [np.concatenate([a, b]) for a, b in zip((simplify(head, x, at, wt, 5200, .01), simplify(head, x, np.c_[n, mv * 4], [.006] * 3 + [.02] * 9, 1500, .03), simplify(head, x, n, [.004] * 3, 260, .1)), (simplify(limb, x, n, [.004] * 3, 5400, .02), simplify(limb, x, n, [.003] * 3, 1500, .05), simplify(limb, x, n, [.002] * 3, 300, .2)))]
    o, count, T = order(lv, len(x)); hv = np.where(faces._headness(g)[s.src[o]] > .001)[0]; f.write_bytes(pickle.dumps((o, count, T, hv))); return o, count, T, hv


@lru_cache(None)
def headskin(g):
    """Those of the body's vertices that the face moves (their places in that list), and a tree over them, for things that sit on the head."""
    s, _ = people(g); o, _, _, hv = levels(g); p = body.figure(g)[:BODY][s.src[o[hv]]]; i = np.where(faces._headness(g)[s.src[o[hv]]] > .5)[0]; return i, cKDTree(p[i])


def hold(g, x, reach=.05, keep=.16):
    """Which head vertex each point goes along with, and how much."""
    if g == 'female': return hers.hold(x, her()[2], reach, keep)
    i, tree = headskin(g); d, j = tree.query(x); return i[j].astype('<u2'), u8(1 - smooth(reach, keep, d))


def hairdo(name):
    import styles, hair
    f, g = styles.ALL[name]; H, layer = f(g); layer = np.asarray(layer); size = grey(OUT / f'{name}.webp', layer, 78); meta = dict(slot='hair', sex=g)
    if not H.x: return dict(meta, empty=True), size
    G = H.done(); x, tri = G['x'], G['tri']; x = hers.refit(x) if g == 'female' and not getattr(H, 'fitted', False) else x; n = len(x); J = body.pose(g).J
    # three levels: everything; every second lock, wider; a rough hull
    t1 = simplify(tri, x, np.c_[G['n'], G['uv'] * .1], [.01] * 3 + [.02] * 2, min(len(tri) // 3, 3200), .03); t2 = simplify(tri, x, G['n'], [.004] * 3, 260, .25)
    if len(t2) > 420: import meshoptimizer as mo; t2 = sloppy(tri, x, 300)
    o, count, T = order([tri, t1, t2], n); neck = J[BI['neck'], 1]; y = x[:, 1]; W = np.zeros((n, NB)); below = smooth(neck + .02, neck - .16, y); sw = np.clip(G['swing'], 0, 1); behind = smooth(.02, -.03, x[:, 2]); W[:, XB['braids']] = (.55 if g == 'male' else .16) * sw * behind; W[:, BI['spine3']] = below * (1 - W[:, XB['braids']]) * .8; W[:, BI['head']] = 1 - W.sum(1)
    if g == 'female' and below.max() > .5:  # what lies on back and chest goes with the skin under it, or it would sink in as she shifts her weight
        p, Wb, _ = form(g); ok = np.where((Wb[:, [BI[b] for b in ('spine1', 'spine2', 'spine3', 'hips', 'neck', 'shoulder.L', 'shoulder.R')]].sum(1) > .70))[0]; d, j = cKDTree(p[ok]).query(x, k=12); v = 1 / (d + .02)**2; Wt = np.hstack([(Wb[ok][j] * (v / v.sum(1, keepdims=True))[..., None]).sum(1), np.zeros((n, len(EXTRA)))]); k = smooth(neck + .015, neck - .11, y)[:, None]; s_ = W[:, [XB['braids']]] * k; H1 = np.zeros((n, NB)); H1[:, BI['head']] = 1; W = H1 * (1 - k) + Wt * (k - s_); W[:, XB['braids']] = s_[:, 0]
    J4, W4 = skinning(W[o]); hi, hk = hold(g, x)
    # tips are drawn paler, so tell cards from solid ropes: the picture number carries it
    if g == 'female': x = hers.lower(x)
    a = dict(p=i16(x[o], 1 / MM), n=i8(G['n'][o]), uv=i16(G['uv'][o], 512), tip=u8(np.clip(G['tip'][o], 0, 1)), shade=u8(G['shade'][o]), second=u8(G['second'][o]), tile=G['tile'][o].astype('u1'), j=J4, w=W4, at=hi[o], hold=hk[o], **index(T)); size += box(OUT / f'{name}.bin', dict(count=count, tris=[len(q) for q in T]), a); return dict(meta, long=bool(y.min() < neck - .02)), size


def sloppy(tri, x, target):
    import ctypes, meshoptimizer as mo
    from meshoptimizer._loader import lib
    f = lib.meshopt_simplifySloppy; V, Z = ctypes.c_void_p, ctypes.c_size_t; idx = np.ascontiguousarray(tri.astype(np.uint32).ravel()); out = np.zeros(len(idx), np.uint32); p = np.ascontiguousarray(x.astype(np.float32)); ptr = lambda v: v.ctypes.data_as(ctypes.c_void_p); args = [V, V, Z, V, Z, Z] + ([V] if VERSION() >= 1010 else []) + [Z, ctypes.c_float, V]; f.argtypes = args; f.restype = Z; extra = [None] if VERSION() >= 1010 else []; n = f(ptr(out), ptr(idx), len(idx), ptr(p), len(p), 12, *extra, target * 3, 1.0, None); return out[:n].reshape(-1, 3).astype(int)


@lru_cache(None)
def VERSION():
    import meshoptimizer; v = getattr(meshoptimizer, '__version__', '0.23'); a = v.split('.'); return int(a[0]) * 10000 + int(''.join(c for c in a[1] if c.isdigit()) or 0) * 1000 if int(a[0]) else (1010 if int(''.join(c for c in a[1] if c.isdigit())) >= 26 else 0)


def extra(name):
    import extras
    f, m = extras.ALL[name]; g = m['sex']; G = f(g).done(); x, tri = G['x'], G['tri']; n = len(x); slot = m['slot']; x = hers.refit(x, slot) if g == 'female' and slot in ('hat', 'eyes', 'ears') else x; J = body.pose(g).J; p, W, D = form(g)
    if slot in ('shoes', 'socks'):
        tri = simplify(tri, x, G['n'], [.004] * 3, 1300, .02) if slot == 'socks' else tri; t1 = simplify(tri, x, np.c_[G['n'], G['slot']], [.004] * 3 + [.02], max(260, len(tri) // 4), .02); t2 = sloppy(tri, x, 72)
    else: t1 = simplify(tri, x, np.c_[G['n'], G['slot']], [.004] * 3 + [.02], max(80, len(tri) // 4), .02); t2 = sloppy(tri, x, 60 if slot == 'hat' else 12)
    if not len(t2): t2 = t1[:0]
    o, count, T = order([tri, t1, t2] if len(t2) else [tri, t1, t1[:1]], n); big = W.argmax(1); fig = body.figure(g)[:BODY]; fit = {}
    if slot in ('hat', 'eyes', 'ears'): w = np.zeros((n, len(BONES))); w[:, BI['head']] = 1; hi, hk = hold(g, x); fit = dict(at=hi[o], hold=hk[o])
    else:
        ok = np.isin(big, [BI[f'{b}.{s}'] for b in ('foot', 'toe', 'shin') for s in 'LR']) if slot in ('shoes', 'socks') else np.isin(big, [BI[f'{b}.{s}'] for b in ('hand', 'forearm') for s in 'LR']) if slot == 'wrist' else np.isin(big, [BI[b] for b in (('spine1', 'spine2', 'spine3', 'shoulder.L', 'shoulder.R', 'neck') if slot == 'neck' else ('hips', 'spine1', 'spine2'))]); i = np.where(ok)[0]; w = np.zeros((n, len(BONES)))
        for sx in ((1, -1) if slot in ('shoes', 'wrist', 'socks') else (0,)): m_ = (x[:, 0] * sx > 0) if sx else np.ones(n, bool); q = i[fig[i, 0] * sx > 0] if sx else i; d, j = cKDTree(fig[q]).query(x[m_], k=24); v = 1 / (d + .02) ** 2; w[m_] = (W[q][j] * (v / v.sum(1, keepdims=True))[..., None]).sum(1)
    if slot == 'neck':  # what hangs round the neck stays on the chest: it does not ride up with the shoulders when the arms are raised
        for b, k in (('shoulder.L', .7), ('shoulder.R', .7), ('neck', .5)): w[:, BI['spine3']] += w[:, BI[b]] * k; w[:, BI[b]] *= 1 - k
    fixed = G['bone'] >= 0; w[fixed] = 0; w[fixed, G['bone'][fixed]] = 1; j = cKDTree(p).query(x)[1]; J4, W4 = skinning(w[o]); hid = {}
    if slot == 'socks' or slot == 'shoes' and not m.get('bare'): s, t = people(g); c = covered(g, x, tri, slot, m, []); hid = dict(hides=np.packbits(c[s.src], bitorder='little'))
    change = {} if slot in ('hat', 'eyes', 'ears') else {f'd_{k}': i8(v[j][o], 1 / DELTA) for k, v in D.items()}
    if g == 'female' and slot in ('hat', 'eyes', 'ears'): x = hers.lower(x)
    size = box(OUT / f'{name}.bin', dict(count=count, tris=[len(q) for q in T], axes=list(D) if change else []), dict(p=i16(x[o], 1 / MM), n=i8(G['n'][o]), shade=u8(G['shade'][o]), slot=G['slot'][o].astype('u1'), j=J4, w=W4, **fit, **change, **hid, **index(T))); return dict({k: v for k, v in m.items() if v is not None}, slots=int(G['slot'].max()) + 1), size


@lru_cache(None)
def her():
    """The woman's body with the plotted heads, made once."""
    f = body.CACHE / 'hers.pkl'; t = max(p.stat().st_mtime for p in (hers.HERE / 'light.npz', Path(hers.__file__)))
    if f.exists() and f.stat().st_mtime > t: return pickle.loads(f.read_bytes())
    r = hers.person(); f.write_bytes(pickle.dumps(r)); return r


def person(g):
    """A body: the skin that can be seen, eyes, lashes and mouth, all faces, three moves of the face and the builds."""
    if g == 'female':
        meta, a, _, _ = her(); size = box(OUT / 'body_female.bin', meta, a) + hers.pictures(OUT) + grey(OUT / 'limbs_female.webp', skin.paint_limbs(g), 76); rig(g); return meta, size
    s, tri = people(g); fig = body.figure(g); n0 = len(s.src); N = mh.normals(fig[:BODY], body.TRI); base = faces.head(g); own = leads.shape(g); F = [faces.head(g, k) - base for k in range(faces.count(g))] + [own - base]; moves = {k: faces.head(g, 0, k) - faces.head(g, 0) for k in faces.MOVES}; D = {a: (body.figure(g, a) - fig)[:BODY] for a in body.AXES[g]}
    x = fig[:BODY][s.src]; n = N[s.src]; W = np.hstack([W22[:BODY][s.src], np.zeros((n0, len(EXTRA)))]); suv = np.where((s.chart == 0)[:, None], scalp.uv(g, faces.head(g)[:BODY][s.src]), 0)
    # the small parts of the face, each with its own changes
    raw = faces.raw; ex, eu, et = faces.eyes(g, raw(g)); parts = {}
    def small(f, lead):  # points for the plain face, every face (the lead's last) and every move
        P0 = f(None, None); return P0, [f(k, None) - P0 for k in range(len(F) - 1)] + [lead - P0], [f(0, k) - f(0, None) for k in moves]
    back = lambda k, m: faces._anchor(g, body.figure(g)) - faces._anchor(g, body.pose(g)(raw(g, k, m)))
    eye = lambda rings, segs: small(lambda k, m: faces.eyes(g, raw(g, k), rings, segs)[0] + back(k, None), leads.eyes(g, rings, segs)[0]); hd = lambda k, m: faces.head(g, k, m)[:BODY]
    for name, get, uv, t in (('eyes', eye(2, 8), faces.eyes(g, raw(g), 2, 8)[1], faces.eyes(g, raw(g), 2, 8)[2]), ('eye', eye(6, 18), faces.eyes(g, raw(g), 6, 18)[1], faces.eyes(g, raw(g), 6, 18)[2]), ('lash', small(lambda k, m: faces.lashes(g, hd(k, m), .0085 if g == 'female' else .0050)[0], faces.lashes(g, own[:BODY], .0085 if g == 'female' else .0050)[0]), *faces.lashes(g, hd(None, None))[1:]), ('mouth', small(lambda k, m: faces.mouth(hd(k, m))[0], faces.mouth(own[:BODY])[0]), None, faces.mouth(hd(None, None))[1]), ('teeth', small(lambda k, m: faces.mouth(hd(k, m if m != 'talk' else None))[2], faces.mouth(own[:BODY])[2]), None, faces.mouth(hd(None, None))[3])):
        q, fs, ms = get; nn = mh.normals(q, t); nn = nn if (nn[:, 2].mean() > 0) or name == 'mouth' else -nn; parts[name] = dict(p=q, uv=np.zeros((len(q), 2)) if uv is None else uv, n=nn, t=t, f=np.stack(fs), m=np.stack(ms))
    o, count, T, hv = levels(g); J4, W4 = skinning(W[o]); meta = dict(count=count, tris=[len(q) for q in T], axes=list(D), faces=len(F), lead=len(F) - 1, young=len(faces.YOUNG[g]), moves=list(moves), tall=body.TALL[g], head=BI['head'], joints={b if isinstance(b, str) else b[0]: [round(float(c), 4) for c in body.pose(g).J[i]] for i, b in enumerate(BONES)}, parts={k: [len(v['p']), len(v['t'])] for k, v in parts.items()}, brows=len(faces.BROWS[g]))
    a = dict(src=o.astype('<u2'), p=i16(x[o], 1 / MM), n=i8(n[o]), uv=i16(s.uv[o], 8192), scalp=i16(suv[o], 8192), chart=s.chart[o].astype('u1'), j=J4, w=W4, headed=hv.astype('<u2'), **{f'd_{k}': i8(v[s.src[o]], 1 / DELTA) for k, v in D.items()}, faces=i8(np.stack([f[:BODY][s.src[o[hv]]] for f in F]), 1 / DELTA), moves=i8(np.stack([moves[k][:BODY][s.src[o[hv]]] for k in moves]), 1 / DELTA), **index(T))
    for k, v in parts.items(): a.update({f'{k}_p': i16(v['p'], 1 / MM), f'{k}_n': i8(v['n']), f'{k}_uv': i16(v['uv'], 512 if k == 'lash' else 8192), f'{k}_t': v['t'].astype('<u2').ravel(), f'{k}_faces': i8(v['f'], 1 / DELTA), f'{k}_moves': i8(v['m'], 1 / DELTA)})
    size = box(OUT / f'body_{g}.bin', meta, a)
    for nm, im, q in ((f'skin_{g}', faces.paint_skin(g), 72), (f'skin_{g}_old', faces.paint_skin(g, True), 72), (f'brows_{g}', faces.paint_brows(g), 70)): size += grey(OUT / f'{nm}.webp', im, q)
    size += grey(OUT / f'limbs_{g}.webp', skin.paint_limbs(g), 76); rig(g); return meta, size


def rig(g):
    """The skeleton alone, with both hands so the game can measure how they lie."""
    from rig import write_glb
    from types import SimpleNamespace
    J = body.pose(g).J; p = body.figure(g)[:BODY]; W = W22[:BODY]; hand = W[:, [BI['hand.L'], BI['hand.R']]].sum(1) > .5; t = body.TRI[hand[body.TRI].all(1)]; t = simplify(t, p, mh.normals(p, body.TRI), [.004] * 3, 500, .05); u, q = compact(t); hip = J[BI['thigh.L'], 1]; W = np.hstack([W[u], np.zeros((len(u), len(EXTRA)))]); z = J[BI['hips'], 2]; head = J[BI['head']]
    at = {'hem': (0, hip + .10, z), 'skirt_front': (0, hip, z), 'skirt_back': (0, hip, z), 'braids': (0, head[1] - .02, head[2] - .075)}
    write_glb(OUT / f'rig_{g}.glb', [SimpleNamespace(name='hands', pos=p[u], nrm=mh.normals(p, body.TRI)[u], uv=np.zeros((len(u), 2)), W=W, tri=q, tex=Image.new('RGB', (4, 4)), rough=1, normal_tex=None, alpha=None, double=False)], J, 'cta tools/people', extra=[(n, par, at[n]) for n, par in EXTRA])


def pictures(_=None):
    """What everybody shares: hair pictures, make-up, beards, cloth patterns and chest pictures."""
    import hair, prints
    size = 0; T = hair.tiles()
    for k in hair.TILES: size += grey(OUT / f'hair_{k}.webp', T[k], 82)
    a, b = faces.paint_beards(); size += grey(OUT / 'beards_0.webp', a, 70) + grey(OUT / 'beards_1.webp', b, 70); names, ims = prints.everything(); ims += [ims[0] * 0] * (-len(ims) % 8); Image.fromarray(np.block([[*ims[k:k + 8]] for k in range(0, len(ims), 8)])).save(OUT / 'prints.webp', 'WEBP', quality=86, method=6); return dict(names=names, size=[prints.SIZE.get(n, 0) for n in names], tiles=list(hair.TILES)), size + (OUT / 'prints.webp').stat().st_size


def one(job):
    kind, name = job; t = time.time()
    try: meta, size = {'garment': garment, 'hair': hairdo, 'extra': extra, 'body': person, 'pictures': pictures}[kind](name); return kind, name, meta, size, time.time() - t, None
    except Exception: return kind, name, None, 0, time.time() - t, traceback.format_exc(limit=5)


if __name__ == '__main__':
    import extras, garments, styles
    OUT.mkdir(parents=True, exist_ok=True); want = sys.argv[1:]; jobs = [('body', 'male'), ('body', 'female'), ('pictures', 'pictures')] + [('garment', n) for n in garments.ALL] + [('hair', n) for n in styles.ALL] + [('extra', n) for n in extras.ALL]; jobs = [j for j in jobs if not want or any(w in f'{j[0]}:{j[1]}' for w in want)]; f = OUT / 'people.json'; M = json.loads(f.read_text()) if f.exists() else dict(items={}, body={}); total = 0; bad = 0
    form('male'); headskin('male'); form('female'); her()
    with get_context('fork').Pool(int(os.environ.get('JOBS', 4))) as pool:
        for kind, name, meta, size, dt, err in pool.imap_unordered(one, jobs, chunksize=1):
            if err: bad += 1; print(name, 'FAILED\n' + err, flush=True); continue
            total += size; print(f'{name:24s} {size / 1024:6.0f} kB {dt:5.1f}s', flush=True)
            if kind == 'body': M['body'][name] = {k: meta[k] for k in ('faces', 'lead', 'young', 'moves', 'axes', 'tall', 'brows', 'mixes') if k in meta}
            elif kind == 'pictures': M['prints'] = meta
            else: M['items'][name] = meta
    M['items'] = dict(sorted(M['items'].items())); f.write_text(json.dumps(M, separators=(',', ':'))); print(f'{len(jobs)} made, {bad} failed, {total / 1e6:.1f} MB')
