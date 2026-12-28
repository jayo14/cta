"""The women's heads in the game: the plotted light heads (plotted/light.py) set on the body, twelve young faces and four older ones mixed from four women, Favour's own,
and everything that is worn on the head moved from the old head's shape to theirs."""
import os
from functools import lru_cache
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
import body, faces, mh, skin
from mh import BI, BODY, smooth
HERE = Path(__file__).resolve().parent / 'plotted'; EYES = np.array([0, 1.5585, 0]); K = 78.0
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
# young faces: two of the four women and how much of the second, then what is changed (see `tweak`); older ones; Favour
FACES = [(0, 0, 0, {}), (1, 1, 0, {}), (2, 2, 0, {}), (3, 3, 0, {}), (0, 1, .5, dict(nose=.05)), (0, 2, .5, dict(lips=.9)), (3, 0, .45, dict(jaw=-1.2)), (1, 2, .5, dict(nose=-.04)), (3, 1, .5, dict(cheek=1.2)), (2, 3, .5, dict(nose=.06, lips=.6)), (1, 0, .3, dict(jaw=1.8, cheek=.8)), (2, 0, .3, dict(jaw=-1.6, chin=1.6)),
         (3, 0, .35, dict(old=1, jaw=2.2)), (1, 2, .4, dict(old=1, cheek=-1.2)), (0, 3, .4, dict(old=1, jaw=3.0, cheek=1.6)), (2, 3, .4, dict(old=1, nose=.07)), (4, 4, 0, {})]
YOUNG = 12


@lru_cache(None)
def Z(): return dict(np.load(HERE / 'light.npz'))


def tweak(X, nose=0, lips=0, jaw=0, cheek=0, chin=0, old=0):
    """Small changes to a face in its own millimetres, the same for skin, mouth and teeth."""
    X = X.copy(); x, y, z = X.T; s = np.sign(x); ax = np.abs(x); g = lambda cx, cy, rx, ry: np.exp(-((ax - cx) / rx)**2 - ((y - cy) / ry)**2); f = z > -30; jaw = jaw + 1.4 * old
    X[:, 0] += x * nose * g(0, -36, 24, 11) * f + s * (jaw * g(48, -72, 24, 26) + cheek * g(50, -34, 20, 20)) * (z > -75) - s * .25 * chin * g(16, -96, 12, 12) * f
    X[:, 2] += (lips * (g(0, -58, 24, 6) + g(0, -72, 22, 6)) + cheek * .8 * g(36, -32, 18, 16) + chin * .3 * g(0, -96, 16, 12)) * f; X[:, 1] -= (chin * sm(-78, -100, y) * sm(40, 15, ax) + old * 2.2 * g(42, -74, 18, 18)) * f; X[:, 2] += old * (1.2 * g(34, -78, 12, 14) - 1.0 * g(27, -52, 7, 14)) * f; return X


def posed(X):
    """Head tipped as in the pictures, in the body's metres. The new eyes stand 7 mm further out than the old ones: that puts the neck half-way between both."""
    w = np.radians(float(Z()['pitch'])) * sm(-138, -100, X[..., 1] + .55 * (X[..., 2] + 104)); y, z = X[..., 1] + 70, X[..., 2] + 95; Y = np.stack([X[..., 0], y * np.cos(w) - z * np.sin(w) - 70, y * np.sin(w) + z * np.cos(w) - 95], -1); return Y / 1000 + shift()


@lru_cache(None)
def shift():
    e, _, _ = faces.eyes('female', faces.raw('female')); ball = Z()['balls'][:4, 0].mean(0); w = np.radians(float(Z()['pitch'])); y, z = ball[1] + 70, ball[2] + 95; b = np.array([0, y * np.cos(w) - z * np.sin(w) - 70, y * np.sin(w) + z * np.cos(w) - 95]) / 1000; return np.array([0, e[:, 1].mean() - b[1], e[:, 2].max() - .012 + .007 - b[2]])


@lru_cache(None)
def old_body():
    """The woman's body without its head: her skin from the root of the neck down, and the open edge the new neck joins."""
    import pack
    s, tri = pack.people('female'); fig = body.figure('female')[:BODY]; x = fig[s.src]; ch = s.chart[tri[:, 0]]; low = x[tri][..., 1].max(1) < CUT; keep = tri[(ch == 1) | low]; w = s.src[keep]; e = np.sort(np.concatenate([w[:, [0, 1]], w[:, [1, 2]], w[:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True); u = u[n == 1]; u = u[(fig[u][..., 1] > 1.36).all(1) & (np.abs(fig[u][..., 0]) < .09).all(1)]; v = np.unique(u); c = fig[v].mean(0); v = v[np.argsort(np.arctan2(fig[v, 0], fig[v, 2] - c[2]))]; assert len(u) == len(v), (len(u), len(v)); return s, keep, v
CUT = 1.427


def neck_at(th, y):
    """The old neck's surface at an angle from the front (radians) and a height."""
    import pack
    s, tri = pack.people('female'); fig = body.figure('female')[:BODY]; q = np.unique(s.src[tri[s.chart[tri[:, 0]] == 0]]); P = fig[q]; out = np.zeros((len(th), 3)); m = (P[:, 1] > 1.38) & (P[:, 1] < 1.50) & (np.abs(P[:, 0]) < .075); P = P[m]; c = lambda h: np.stack([0 * h, h, .002 + .28 * (h - 1.43)], -1); d = P - c(P[:, 1]); a = np.arctan2(d[:, 0], d[:, 2]); r = np.hypot(d[:, 0], d[:, 2]); ok = r < .062; tree = cKDTree(np.stack([np.sin(a[ok]) * .05, np.cos(a[ok]) * .05, P[ok, 1]], 1)); dist, j = tree.query(np.stack([np.sin(th) * .05, np.cos(th) * .05, y], 1), k=8); w = 1 / (dist + .002)**2; R = (r[ok][j] * w).sum(1) / w.sum(1); C = c(y); return C + np.stack([R * np.sin(th), 0 * R, R * np.cos(th)], 1)


def seat(X):
    """One face's points on the body, its neck running into hers."""
    L = Z(); U = L['U']; Y = posed(X); u, v = np.where(np.isfinite(U[:, 0]), U[:, 0], 0), np.where(np.isfinite(U[:, 1]), U[:, 1], 0); au = np.abs(u); b = sm(-104 + 24 * sm(36, 80, au), -123, v) * np.isfinite(U[:, 0]); m = b > 0; n = neck_at(u[m] / K, EYES[1] + v[m] / 1000 + .003); Y[m] = Y[m] * (1 - b[m])[:, None] + n * b[m][:, None]; return Y


def mix(A, i): a, b, m, _ = FACES[i]; return A[a] * (1 - m) + A[b] * m


@lru_cache(None)
def heads():
    """Points of every face (faces x points x 3) in metres, and their common middle, on which hats and hair are fitted."""
    P = np.stack([seat(tweak(mix(Z()['P'], i), **FACES[i][3])) for i in range(len(FACES))]); return P, P[:4].mean(0)


def turned(D):  # small movements, tipped with the head
    w = np.radians(float(Z()['pitch'])); return np.stack([D[..., 0], D[..., 1] * np.cos(w) - D[..., 2] * np.sin(w), D[..., 1] * np.sin(w) + D[..., 2] * np.cos(w)], -1) / 1000


def lower(x, by=.022):
    """The old body's neck is long for these heads. The last step for everything a woman has on or above her neck: down by 2 cm, taken up between collar and jaw; the shoulders stay."""
    x = np.array(x, float); back = smooth(.03, -.05, x[..., 2]); out = smooth(.06, .09, np.abs(x[..., 0])); lo, hi = 1.36 + .04 * back + .06 * out, 1.44 + .05 * back + .05 * out; t = np.clip((x[..., 1] - lo) / (hi - lo), 0, 1); x[..., 1] -= by * t * t * (3 - 2 * t); return x


# ---- from the old head to the new ones
CORE = np.array([0, 1.5765, .012])
def _ball(P):
    d = P - CORE; r = np.linalg.norm(d, axis=1); return cKDTree(d / r[:, None]), r


@lru_cache(None)
def change():
    """How much further out the new head is in every direction."""
    p = faces.head('female')[:BODY]; q = np.unique(skin.Q[skin.ISL == 0]); q = q[(p[q, 1] > 1.42)]; n = mh.normals(p, body.TRI); d = p[q] - CORE; r = np.linalg.norm(d, axis=1); dirs = d / r[:, None]; out = (n[q] * dirs).sum(1) > .25; ear = (np.abs(p[q, 0]) > .066) & (np.abs(p[q, 1] - 1.545) < .040) & (np.abs(p[q, 2] - .005) < .035); old = _ball(p[q][out & ~ear]); B = heads()[1][:int(Z()['nh'])]; U = Z()['U'][:len(B)]; ok = U[:, 1] > -100; ok[np.r_[Z()['rimL'], Z()['rimR']]] = True; new = _ball(B[ok]); return old, new


def out_by(dirs, which, k=14):
    t, r = change()[which]; d, j = t.query(dirs, k=k); w = np.exp(-(d / .10)**2) + 1e-9; return (r[j] * w).sum(1) / w.sum(1)


def refit(x, slot='hair'):
    """Moves what was made for the old head onto the new one."""
    x = np.asarray(x, float).copy(); L = Z(); B = heads()[1]
    if slot == 'ears':
        nh, m = int(L['nh']), (len(B) - int(L['nh'])) // 2
        for s, i in ((1, 0), (-1, 1)):
            e = B[nh + i * m:nh + (i + 1) * m]; lobe = e[e[:, 1] < np.percentile(e[:, 1], 14)]; to = np.array([s * np.percentile(np.abs(lobe[:, 0]), 85), lobe[:, 1].mean() + .002, lobe[:, 2].mean()]); q = x[:, 0] * s > 0
            if q.any(): t = x[q]; at = t[t[:, 1] > t[:, 1].max() - .006].mean(0); x[q] += to - at
        return x
    if slot == 'eyes':
        e = faces.eyes('female', faces.raw('female'))[0]; ball = posed(L['balls'][:4, 0].mean(0)[None])[0]; front, back = x[:, 2].max(), x[:, 2].min(); dz = ball[2] - (e[:, 2].max() - .012) + .0035; ear = B[int(L['nh']):]; t = (x[:, 2] - back) / max(front - back, 1e-6); wide = np.abs(B[(np.abs(B[:, 1] - EYES[1]) < .006) & (np.abs(B[:, 2] - .02) < .02)][:, 0]).max(); side = np.abs(x[t < .5][:, 0]).max() if (t < .5).any() else wide; x[:, 0] *= 1 + ((wide + .0025) / side - 1) * sm(1.0, .75, t) + .03 * sm(.75, 1, t); x[:, 2] += dz * t + (ear[:, 2].mean() - .004 - back - .012) * (1 - t) * .5; return x
    d = x - CORE; r = np.linalg.norm(d, axis=1) + 1e-9; dirs = d / r[:, None]; g = out_by(dirs, 1) - out_by(dirs, 0); f = smooth(1.40, 1.47, x[:, 1]) * (1 - .45 * smooth(.02, .10, r - out_by(dirs, 0))); return x + dirs * (g * f)[:, None]


def unfit(x):
    """Where a point of the new head was on the old one (for pictures painted for the old scalp)."""
    d = np.asarray(x, float) - CORE; r = np.linalg.norm(d, axis=1) + 1e-9; dirs = d / r[:, None]; return x + dirs * (out_by(dirs, 0) - out_by(dirs, 1))[:, None]


@lru_cache(None)
def hold_tree(): B = heads()[1]; U = Z()['U']; i = np.where(~(U[:, 1] < -92))[0]; return i, cKDTree(B[i])


def person():
    """The woman's body for the game: as pack.person, but with the plotted heads."""
    import pack
    from pack import EXTRA, MM, DELTA, W22, i8, i16, u8, index, order, skinning, simplify, sloppy, form
    g = 'female'; L = dict(Z()); s, keep, loop = old_body(); H, B = heads(); n1 = len(B); fig = body.figure(g); N0 = mh.normals(fig[:BODY], body.TRI); x0 = fig[:BODY][s.src]; first = {}
    for i in np.unique(keep): first.setdefault(int(s.src[i]), int(i))
    # the strip between the new neck and hers; the body's edge is there twice, as each side has its own picture
    q = np.array([first[int(v)] for v in loop]); e = x0[q]; th = np.arctan2(e[:, 0], e[:, 2] - e[:, 2].mean()); uv_ = np.stack([th * K, (e[:, 1] - EYES[1]) * 1000], 1); uv_ = np.r_[uv_, uv_[:1] + [2 * np.pi * K, 0]]; q = np.r_[q, q[:1]]; edge = n1 + np.arange(len(q)); B = np.r_[B, x0[q]]; H = np.concatenate([H, np.repeat(x0[q][None], len(H), 0)], 1); nt = len(B)
    L['U'] = np.r_[L['U'], uv_]; L['ear'] = np.r_[L['ear'], np.zeros(len(q), bool)]; cu = np.clip(uv_[:, 0], -K * np.pi, K * np.pi); L['A'] = np.r_[L['A'], np.stack([L['wide'] / 2 * (1 + np.sign(cu) * np.interp(np.abs(cu), *L['map_u'])), 1 - np.interp(uv_[:, 1], *L['map_v'])], 1)]; more = np.zeros((len(q), 3))
    ring = L['neck']; a1 = np.arctan2(B[ring, 0], B[ring, 2] - B[ring, 2].mean()); a1[0], a1[-1] = -np.pi, np.pi; A2 = np.r_[th, th[:1] + 2 * np.pi]; strip = []; i = j = 0
    while i < len(ring) - 1 or j < len(q) - 1:
        if j == len(q) - 1 or (i < len(ring) - 1 and a1[i + 1] <= A2[j + 1]): strip.append([ring[i], edge[j], ring[i + 1]]); i += 1
        else: strip.append([ring[i], edge[j], edge[j + 1]]); j += 1
    X = np.r_[B, x0]; strip = np.array(strip); n = np.cross(X[strip[:, 1]] - X[strip[:, 0]], X[strip[:, 2]] - X[strip[:, 0]]); c = X[strip].mean(1) - [0, 0, .003]; c[:, 1] = 0; bad = (n * c).sum(1) < 0; strip[bad] = strip[bad][:, ::-1]; T = L['T']; lowneck = keep[s.chart[keep[:, 0]] == 0] + nt; limb = keep[s.chart[keep[:, 0]] == 1]
    # normals of every face, continuous over the seam at the back and into the neck
    weld = np.arange(nt); U = L['U']; k = np.where(U[:, 0] > K * np.pi - .01)[0]; k2 = np.where(U[:, 0] < -K * np.pi + .01)[0]
    for i in k: weld[i] = k2[np.argmin(np.abs(U[k2, 1] - U[i, 1]))]
    def nrm(P):
        n = np.zeros((nt, 3)); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(n, weld[T[:, c]], f) for c in range(3)]; n = n[weld]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; b = np.where(np.isfinite(U[:, 1]), sm(-112, -126, U[:, 1]), 0)[:, None]; m = b[:, 0] > 0; d, j = cKDTree(fig[:BODY]).query(P[m]); n[m] = n[m] * (1 - b[m]) + N0[j] * b[m]; return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
    NF = np.stack([nrm(P) for P in H]); nb = nrm(B); NN = np.r_[nb, N0[s.src]]
    # bones, builds and the body's own numbers come from the nearest skin
    p, W, D = form(g); p0 = fig[:BODY]; back = unfit(B); d, j = cKDTree(p0).query(back, k=10); w = 1 / (d + .004)**2; w /= w.sum(1, keepdims=True); W1 = np.r_[(W22[:BODY][j] * w[..., None]).sum(1), W22[:BODY][s.src]]; Dv = {a: (body.figure(g, a) - fig)[:BODY] for a in body.AXES[g]}; Dv = {a: np.r_[(v[j] * w[..., None]).sum(1), v[s.src]] for a, v in Dv.items()}; src = np.r_[cKDTree(x0).query(back)[1], np.arange(len(x0))]; W1 = np.hstack([W1, np.zeros((len(W1), len(EXTRA)))])
    # three meshes
    f = pickle_levels(limb, x0, N0[s.src]); at = np.c_[nb, L['A'] * .5]; t1 = simplify(T, B, at, [.004] * 3 + [.05] * 2, 1500, .03, True); lv = [np.concatenate([T, strip, lowneck, f[0] + nt]), np.concatenate([t1, strip, lowneck, f[1] + nt]), np.concatenate([far_head(B, T, nb), strip[::1], simplify(lowneck, X, NN, [.002] * 3, 60, .3), f[2] + nt])]
    o, count, TT = order(lv, len(X)); is_new = o < nt; hv = np.where(is_new)[0]; t_ = o[hv]; import scalp; import pickle
    flat = limb_flat(s, x0); uv = np.r_[np.where(L['ear'][:, None], L['A'], L['A']), np.where((s.chart == 0)[:, None], flat, s.uv)]; suv = np.r_[np.where(L['ear'][:, None], 2.0, scalp.uv(g, back)), np.zeros((len(x0), 2))];  # no hair is painted on ears
    chart = np.r_[np.full(nt, 2), np.ones(len(x0), int)]; J4, W4 = skinning(W1[o]); org = body.pose(g).J[BI['head']]
    BLK = np.stack([np.r_[turned(mix(L['blink'], i)), more] for i in range(len(FACES))]); eyelid = np.where(np.abs(BLK).max((0, 2)) > 2e-5)[0]; pos = np.full(nt, -1); pos[t_] = np.arange(len(t_)); eyelid = eyelid[pos[eyelid] >= 0]; parts = {}; TALK = np.r_[turned(L['talk'].mean(0)), more]
    for name in ('eyes', 'eye', 'lash', 'mouth', 'teeth'):
        P = np.stack([posed(tweak(mix(L[f'{name}_P'], i), **FACES[i][3]) if name in ('mouth', 'teeth') else mix(L[f'{name}_P'], i)) for i in range(len(FACES))]); t = L[f'{name}_T']; m = P[:4].mean(0); n = mh.normals(m, t); n = nudge(name, n); parts[name] = dict(p=m, f=P - m, uv=L[f'{name}_uv'], n=n, t=t, m=np.stack([turned(L[f'{name}_blink']), turned(L[f'{name}_talk']), 0 * m]))
    meta = dict(count=count, tris=[len(q) for q in TT], axes=list(Dv), faces=len(FACES), lead=len(FACES) - 1, young=YOUNG, moves=['blink', 'talk', 'smile'], tall=body.TALL[g], head=BI['head'], joints={b if isinstance(b, str) else b[0]: [round(float(c), 4) for c in body.pose(g).J[i]] for i, b in enumerate(mh.BONES)}, parts={k: [len(v['p']), len(v['t'])] for k, v in parts.items()}, brows=1, mixes=[[a, b, m] for a, b, m, _ in FACES], fine=True)
    A = dict(src=src[o].astype('<u2'), p=i16(lower(X)[o], 1 / MM), n=i8(NN[o]), uv=i16(uv[o], 8192), scalp=i16(suv[o], 8192), chart=chart[o].astype('u1'), j=J4, w=W4, headed=hv.astype('<u2'), **{f'd_{k}': i8(v[o], 1 / DELTA) for k, v in Dv.items()}, faces=i16((H - B)[:, t_], 1 / FINE), normals=i8(NF[:, t_]), talk=i16(TALK[t_], 1 / MOVE), lids=pos[eyelid].astype('<u2'), blinks=i16(BLK[:, eyelid], 1 / MOVE), **index(TT))
    _, same = np.unique(A['p'], axis=0, return_index=True); _, group = np.unique(A['p'], axis=0, return_inverse=True); one = same[group.ravel()]
    for k in ('j', 'w', *(f'd_{q}' for q in Dv)): A[k] = A[k][one]  # points in the same place follow the same bones, or pinholes open where head and body meet
    for k, v in parts.items(): A.update({f'{k}_p': i16(lower(v['p']) - org, 1 / TINY), f'{k}_n': i8(v['n']), f'{k}_uv': i16(v['uv'], 512 if k == 'lash' else 8192), f'{k}_t': v['t'].astype('<u2').ravel(), f'{k}_faces': i16(v['f'], 1 / FINE), f'{k}_moves': i16(v['m'], 1 / MOVE)})
    return meta, A, t_, hv


FINE, TINY, MOVE = 1 / 50000, 1 / 100000, 1 / 50000  # metres: shape changes, the small parts of the face, movements


def nudge(name, n): return np.broadcast_to([0, 0, 1.], n.shape) if name == 'mouth' else n if n[:, 2].mean() > 0 else -n  # the inside of a mouth is dark whichever way it faces


def limb_flat(s, x0):
    """A place on the limbs' picture with nothing on it but skin, by the root of the neck."""
    i = np.where((s.chart == 1) & (x0[:, 1] > 1.24) & (x0[:, 1] < 1.33) & (np.abs(x0[:, 0]) < .15) & (x0[:, 2] > 0))[0]; q = s.uv[i]; return q[np.argmin(np.linalg.norm(q - np.median(q, 0), axis=1))]


def pickle_levels(limb, x, n):
    from pack import simplify
    return simplify(limb, x, n, [.004] * 3, 5400, .02), simplify(limb, x, n, [.003] * 3, 1500, .05), simplify(limb, x, n, [.002] * 3, 300, .2)


def far_head(B, T, n):
    from pack import simplify
    keep = ~Z()['ear'][T[:, 0]]; return simplify(T[keep], B, n, [.003] * 3, 230, .15)


def hold(x, t_, reach=.05, keep=.16):
    """Which point of the head each point goes along with (its place among the head's points), and how much."""
    from pack import u8
    B = heads()[1]; U = Z()['U']; i = np.where((t_ < len(B)) & ~(U[np.minimum(t_, len(B) - 1), 1] < -92))[0]; d, j = cKDTree(B[t_[i]]).query(x); return i[j].astype('<u2'), u8(1 - smooth(reach, keep, d))


def pictures(out):
    from pack import grey
    from PIL import Image
    size = 0; D = Path(os.environ['PLOT'])
    for k in range(5): a = np.asarray(Image.open(D / f'her_{k}.png')); size += grey(out / f'her_{k}.webp', np.dstack([a, np.full(a.shape[:2], 255, 'u1')]), 80)
    for k in ('form', 'age', 'makeup'): size += grey(out / f'her_{k}.webp', np.asarray(Image.open(D / f'her_{k}.png')), 78)
    return size
