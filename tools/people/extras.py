"""Shoes, headwear, glasses, jewellery and the other things people wear: plain geometry in up to four colours (slots 0 to 3)."""
import numpy as np
from functools import lru_cache
import shapely
from scipy.interpolate import RegularGridInterpolator
from scipy.spatial import cKDTree
import scipy.ndimage as nd
import body, faces, mh, scalp, skin
from bake import ao
from mh import BI, BODY, W22, smooth
from tailor import field, landmarks, outside

ALL = {}
def make(slot, sexes='mf', **meta):
    def deco(f):
        for s in sexes: ALL[f'{s}_{f.__name__}'] = (f, dict(slot=slot, sex={'m': 'male', 'f': 'female'}[s], **meta))
        return f
    return deco


class Kit:
    """Geometry in the making: points, normals, a colour slot each, and the bone it hangs from (None: like the skin beneath)."""
    def __init__(s): s.x, s.n, s.slot, s.t, s.k, s.bone = [], [], [], [], 0, []

    def add(s, x, t, slot=0, n=None, bone=None):
        x = np.asarray(x, float).reshape(-1, 3); t = np.asarray(t).reshape(-1, 3); s.x.append(x); s.n.append(mh.normals(x, t) if n is None else np.asarray(n, float).reshape(-1, 3)); s.slot.append(np.full(len(x), slot)); s.bone.append(np.full(len(x), -1 if bone is None else BI[bone])); s.t.append(t + s.k); s.k += len(x); return s

    def sheet(s, X, slot=0, closed=False, flip=None, bone=None, both=0.0):
        """A grid of points X[i, j]. `both`: thickness, to give it an inside as well. `flip`: which way it faces; left out, away from its own middle."""
        a, b = X.shape[:2]; q = np.arange(a * b).reshape(a, b); t = np.concatenate([np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 3)]); x = X.reshape(-1, 3); f = np.cross(x[t[:, 1]] - x[t[:, 0]], x[t[:, 2]] - x[t[:, 0]]); out = (f * (x[t].mean(1) - x.mean(0))).sum() > 0; t = t if (out if flip is None else out != (flip == 'in')) else t[:, ::-1]; n = mh.normals(x, t)
        if closed: m = n.reshape(a, b, 3); e = m[0] + m[-1]; m[0] = m[-1] = e / (np.linalg.norm(e, axis=1, keepdims=True) + 1e-9); n = m.reshape(-1, 3)
        s.add(x, t, slot, n, bone)
        if both: s.add(x - n * both, t[:, ::-1], slot, -n, bone)
        return s

    def rope(s, P, r, slot=0, sides=6, closed=False, bone=None, flat=None):
        """A tube along P. `flat`: (outward normals, half width) makes a ribbon of it instead."""
        P = np.asarray(P, float); T = np.gradient(P, axis=0)
        if closed: T[0] = T[-1] = P[1] - P[-2]
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; r = np.broadcast_to(np.asarray(r, float), len(P))
        if flat is None:
            A = np.cross(T, [0, 1, 0]); bad = np.linalg.norm(A, axis=1) < .2; A[bad] = np.cross(T[bad], [1, 0, 0]); A /= np.linalg.norm(A, axis=1, keepdims=True); B = np.cross(T, A); w = np.linspace(0, 2 * np.pi, sides + 1); X = P[:, None] + (np.cos(w)[None, :, None] * A[:, None] + np.sin(w)[None, :, None] * B[:, None]) * r[:, None, None]; return s.sheet(X, slot, bone=bone, closed=closed)
        N, half = flat; N = N - T * (N * T).sum(1, keepdims=True); N /= np.linalg.norm(N, axis=1, keepdims=True); W = np.cross(T, N); X = np.stack([P - W * half, P - W * half * .9 + N * r[:, None], P + W * half * .9 + N * r[:, None], P + W * half], 1); k = len(s.x); s.sheet(X, slot, bone=bone); m = s.n[k].reshape(len(P), 4, 3)[:, 1:3].sum(1); fl = (m * N).sum() < 0; s.n[k], s.t[k] = (-s.n[k], s.t[k][:, ::-1]) if fl else (s.n[k], s.t[k]); return s

    def blob(s, at, size, slot=0, res=6, bone=None, R=None, power=1.0):
        a, b = np.meshgrid(np.linspace(0, 2 * np.pi, res * 2 + 1), np.linspace(0, np.pi, res + 1)); f = lambda v: np.sign(v) * np.abs(v) ** power; d = np.stack([f(np.sin(b)) * f(np.cos(a)), f(np.cos(b)), f(np.sin(b)) * f(np.sin(a))], -1) * np.broadcast_to(np.asarray(size, float), 3); d = d if R is None else d @ np.asarray(R); return s.sheet(np.asarray(at) + d, slot, closed=False, flip=True, bone=bone)

    def box(s, at, size, slot=0, bone=None, R=None):
        c = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]) * np.asarray(size) / 2; R = np.eye(3) if R is None else np.asarray(R)
        for ax in range(3):
            for sg in (-1, 1): q = c[c[:, ax] * sg > 0]; o = np.array([0, 1, 3, 2]); q = q[o]; n = np.zeros(3); n[ax] = sg; t = np.array([[0, 1, 2], [0, 2, 3]]); t = t if np.cross(q[1] - q[0], q[2] - q[0]) @ n > 0 else t[:, ::-1]; s.add(np.asarray(at) + q @ R, t, slot, np.tile(n @ R, (4, 1)), bone)
        return s

    def mirror(s):
        """Repeat everything on the right side."""
        for x, n, sl, t, b in list(zip(s.x, s.n, s.slot, s.t, s.bone)): t0 = t.min() if len(t) else 0; s.x.append(x * [-1, 1, 1]); s.n.append(n * [-1, 1, 1]); s.slot.append(sl); s.bone.append(np.array([BI[_other(k)] if k >= 0 else -1 for k in b])); s.t.append(t[:, ::-1] - _start(s, x) + s.k); s.k += len(x)
        return s

    def done(s, cover=()):
        x, n, sl, t, b = (np.concatenate(q) for q in (s.x, s.n, s.slot, s.t, s.bone)); return dict(x=x, n=n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9), slot=sl.astype(int), tri=t, bone=b.astype(int), shade=.40 + .60 * smooth(.05, .85, ao(x, n, t, cover, rays=40, size=260)))


def _start(s, x):
    k = 0
    for q in s.x:
        if q is x: return k
        k += len(q)


def _other(k): n = mh.BONES[k] if isinstance(mh.BONES[k], str) else mh.BONES[k][0]; return n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]] if n[-2:] in ('.L', '.R') else n


# ------------------------------------------------------------------ shoes
class Foot:
    """The left foot laid out: s from heel (0) to toe (1), w across (outwards positive), y up, in metres."""
    def __init__(f, g):
        p = body.figure(g)[:BODY]; m = W22[:BODY][:, [BI['foot.L'], BI['toe.L']]].sum(1) > .3; f.g = g; f.p = q = p[m & (p[:, 1] < .16)]; low = q[q[:, 1] < .10]; a, b = low[low[:, 2].argmin()], low[low[:, 2].argmax()]; d = (b - a) * [1, 0, 1]; f.L = np.linalg.norm(d); f.d = d / f.L; f.o = np.array([f.d[2], 0, -f.d[0]]); f.a = a * [1, 0, 1]; f.q = np.stack([(q - f.a) @ f.d, (q - f.a) @ f.o, q[:, 1]], 1); f.sole = shapely.convex_hull(shapely.MultiPoint(f.q[f.q[:, 2] < .055][:, :2]))
        f.k = np.linspace(-.06, 1.06, 57) * f.L; f.top = nd.gaussian_filter1d(np.array([f.q[(np.abs(f.q[:, 0] - k) < .012) & (f.q[:, 2] < (.115 if k < f.L * .42 else .1)), 2].max(initial=.018) for k in f.k]), 1.5)

    def out(f, u): u = np.asarray(u, float); return f.a + u[..., :1] * f.d + u[..., 1:2] * f.o + u[..., 2:] * np.array([0, 1.0, 0])

    def outline(f, room, n=44, toe=0.0, square=0.0):
        """Closed line round the sole, `room` metres outside the foot; `toe`: extra length in front."""
        P = f.sole
        if toe: c = np.array(P.exterior.coords); c[:, 0] += toe * smooth(.75, 1.0, c[:, 0] / f.L); P = shapely.Polygon(c).convex_hull
        P = P.buffer(room + .012).buffer(-.012); e = P.exterior; s = np.linspace(0, e.length, n + 1); q = np.array([e.interpolate(k).coords[0] for k in s[:-1]]); i = np.argmin(q[:, 0]); q = np.roll(q, -i, 0); q = q if (q[1, 1] - q[0, 1]) > 0 else np.roll(q[::-1], 1, 0); q = nd.gaussian_filter1d(q, 1.0, axis=0, mode='wrap'); return q

    def at(f, line, s):
        """Inner and outer edge of an outline at the stations s (metres from the heel)."""
        P = shapely.Polygon(line); out = []
        for k in s: c = P.intersection(shapely.LineString([(k, -1), (k, 1)])); b = c.bounds if not c.is_empty else (0, np.nan, 0, np.nan); out.append((b[1], b[3]))
        return np.array(out)


@lru_cache(None)
def foot(g): return Foot(g)


def sole(K, f, line, thick, slot=1, up=.010, flare=.003, heel=None, step=.30, tread=None, bone_=True):
    """The slab under a shoe: `thick` under the ball, `heel` under the heel (with a step for a heel block)."""
    c = line.mean(0); heel = thick if heel is None else heel; n = len(line); q = np.r_[line, line[:1]]; o = q - c; o /= np.linalg.norm(o, axis=1, keepdims=True); s = q[:, 0] / f.L; t = thick + (heel - thick) * (1 - smooth(step, step + (.30 if heel - thick < .012 else .06), s)); lift = .010 * smooth(.80, 1.05, s); rows_ = [(up, -.004), (up, .0008), (up * .3, .0016 + flare * .4), (-.75, flare), (-1.0, flare - .003)]
    X = np.stack([np.stack([q[:, 0] + o[:, 0] * w, q[:, 1] + o[:, 1] * w, (np.full(n + 1, h) if h > 0 else t * h) + lift * (h < 0)], 1) for h, w in rows_], 1); K.sheet(f.out(X), slot, closed=True); b = X[:, -1]; m = np.r_[b[:-1], [[*b[:-1, :2].mean(0), b[:-1, 2].mean()]]]; K.add(f.out(m), np.array([[i, (i + 1) % n, n] for i in range(n)])[:, ::-1], slot if tread is None else tread)
    b = X[:, 0]; m = np.r_[b[:-1], [[*b[:-1, :2].mean(0), up]]]; K.add(f.out(m), np.array([[i, (i + 1) % n, n] for i in range(n)]), slot)  # what the foot stands on


def arch(f, line, s0, s1, n=14, m=13, over=.006, box=.030, end=True, low=.004, square=.80, round_=.036):
    """The surface over the top of the foot between two stations, from the inner edge of the sole to the outer one."""
    hi = line[:, 0].max(); s = np.linspace(s0, min(s1, hi - .0015), n); s = s0 + (min(s1, hi - .0015) - s0) * np.linspace(0, 1, n) ** (.75 if end else 1); e = f.at(line, s); H = np.maximum(np.interp(s, f.k, f.top) + over, box); H = np.where((s > hi - round_) & end, H * np.sqrt(np.clip(1 - np.clip((s - (hi - round_)) / (round_ + .0002), 0, 1) ** 2.6, .02, 1)), H); th = np.linspace(0, np.pi, m); c, w = e.mean(1), np.diff(e, axis=1)[:, 0] / 2; cu, si = np.sign(np.cos(th)) * np.abs(np.cos(th)) ** square, np.sin(th) ** square; return np.stack([np.repeat(s[:, None], m, 1), c[:, None] - w[:, None] * cu[None], low + (H - low)[:, None] * si[None]], -1)


def wall(f, line, s_open, collar, n=30, m=6, tight=.007, dip=.012, bulge=.004, rise=0.0, meet=None):
    """The back of a shoe: from the sole up to the opening round the ankle, from the inner side round the heel to the outer side. `meet`: the first line of the vamp, which its ends follow."""
    q = line; i = np.where(q[:, 0] <= s_open)[0]; k = np.argmax(np.diff(i) > 1) + 1 if (np.diff(i) > 1).any() else 0; P = np.r_[q[i[k:]], q[i[:k]]] if k else q[i]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u = np.linspace(0, L[-1], n); P = np.stack([np.interp(u, L, P[:, a]) for a in (0, 1)], 1); a = f.q[(np.abs(f.q[:, 2] - collar) < .016) & (f.q[:, 0] < s_open + .01)][:, :2]; T = shapely.convex_hull(shapely.MultiPoint(a)).buffer(tight); c = np.array([min(T.centroid.x, s_open * .5), T.centroid.y]); top = []
    for p in P: r = T.exterior.intersection(shapely.LineString([c, c + (p - c) * 3])); r = np.array(r.coords[0]) if r.geom_type == 'Point' else c + (p - c) * .8; top.append(r)
    top = nd.gaussian_filter1d(np.array(top), 1.5, axis=0, mode='nearest'); h = np.linspace(0, 1, m); g_ = P[:, 0] / f.L; Hc = collar - dip * np.exp(-((g_ - .26) / .13) ** 2) + rise * np.exp(-((g_ - .0) / .07) ** 2); X = P[:, None] * (1 - h[None, :, None]) + top[:, None] * h[None, :, None]; o = P - c; o /= np.linalg.norm(o, axis=1, keepdims=True); X = X + o[:, None] * (bulge * np.sin(np.pi * h))[None, :, None]; X = np.concatenate([X, (Hc[:, None] * h[None] ** .9 + .003 * (1 - h[None]))[..., None]], -1)
    if meet is not None:
        k = len(meet) // 2; hi = meet[:, 2].max() - .004
        for side in (0, 1):
            c_ = meet[:k + 1] if side == 0 else meet[k:][::-1]; j0 = 0 if (P[0, 1] < P[-1, 1]) == (side == 0) else n - 1
            for e in range(6): j = j0 + e if j0 == 0 else j0 - e; w = (1 - e / 6) ** 1.2; y = np.minimum(X[j, :, 2], hi); X[j, :, 1] = X[j, :, 1] * (1 - w) + (np.interp(y, c_[:, 2], c_[:, 1]) + (.0012 if side else -.0012)) * w; X[j, :, 2] = X[j, :, 2] * (1 - w) + y * w
    return X


def opening(K, f, X, slot, r=.004):
    """Padding round the top edge of a wall."""
    K.rope(f.out(X[:, -1] + [0, 0, -.001]), r, slot, 6)


def laces(K, f, V, rows_, slot=2, r=.0021, half=.017):
    """Laces across the top, lying on the vamp grid V."""
    from scipy.interpolate import griddata
    P = V.reshape(-1, 3); c = V[:, V.shape[1] // 2, 1]
    for k in rows_:
        w = np.linspace(-half, half, 7); mid = np.interp(k, V[:, 0, 0], c); y = griddata(P[:, :2], P[:, 2], np.stack([k + .003 * np.sign(w) * 0 + 0 * w, mid + w], 1), method='linear'); ok = np.isfinite(y); K.rope(f.out(np.stack([np.full(7, k), mid + w, y + .0018], 1)[ok]), r, slot, 5); K.rope(f.out(np.stack([np.full(7, k + .006) + .010 * np.linspace(-1, 1, 7), mid + w, y + .0030], 1)[ok]), r * .85, slot, 5)


def tongue(K, f, V, collar, slot, wide=.022, long_=.026, lean=.75):
    """From the front of the opening up the front of the ankle."""
    a = V[0]; m = a.shape[0] // 2; w = np.linspace(-1, 1, 7); t = np.linspace(0, 1, 6); y0 = np.interp(a[m, 1] + w * wide, a[:, 1], a[:, 2]); X = np.stack([np.stack([a[m, 0] + .018 - t * long_ * lean - .004, np.full(6, a[m, 1] + q * wide * 1), y - .003 + t * long_ - .010 * q * q * t], 1) for q, y in zip(w, y0)], 1); K.sheet(f.out(X), slot, both=.004)


def sneaker(g, thick, heel, room=.007, slot_sole=1, opening_=.47, collar=.082, box=.036, panels=True, toe=.002, flare=.004, foxing=False, over=.009, strip=True):
    f = foot(g); K = Kit(); line = f.outline(room, toe=toe); so = opening_ * f.L; V = arch(f, line, so - .012, 9, over=over, box=box); K.sheet(f.out(V), 0); W = wall(f, line * [1, 1] + 0, so + .006, collar * (1.0 if g == 'male' else .93), tight=.010, bulge=.007, rise=.006, meet=V[0]); K.sheet(f.out(W), 0); c = W.copy(); K.sheet(f.out(c * [1, 1, 1] - (c - c.mean(0, keepdims=True)) * [.06, .10, 0]), 3, flip='in'); opening(K, f, W, 3, .0055); tongue(K, f, V, collar, 0); laces(K, f, V, np.linspace(so + .004, so + .050, 4)); sole(K, f, f.outline(room + .003, toe=toe), thick, slot_sole, up=.012 if foxing else .010, flare=flare, heel=heel)
    if panels:  # overlays in the second colour: toe guard, heel tab, side stripe
        a = V[-7:].copy(); a[..., 2] += .0012; a[..., 0] += .0010; keep = np.r_[0:5]; K.sheet(f.out(a[:, :5]), 2); K.sheet(f.out(a[:, -5:]), 2); h = W[11:19].copy(); hc = h - W.mean((0, 1)); hc[..., 2] = 0; h = h + hc / (np.linalg.norm(hc, axis=-1, keepdims=True) + 1e-9) * .0014; K.sheet(f.out(h[:, 2:]), 2)
    if foxing: q = f.outline(room + .0052, toe=toe); X = np.stack([np.c_[np.r_[q, q[:1]], np.full(len(q) + 1, h)] for h in (-.004, -.007)], 1); K.sheet(f.out(X), 2, closed=True)
    return K


@make('shoes', lift=.034)
def sneaker_chunky(g): return sneaker(g, .026, .034, room=.010, flare=.007, box=.042).mirror()


@make('shoes', lift=.022)
def sneaker_low(g): return sneaker(g, .020, .022, room=.006, flare=.002, box=.034).mirror()


@make('shoes', lift=.018)
def canvas(g): return sneaker(g, .016, .018, room=.005, flare=.001, box=.030, panels=False, foxing=True, over=.007).mirror()


@make('shoes', lift=.027)
def loafer(g):
    """Chunky slip-ons with a strap over the instep."""
    f = foot(g); K = Kit(); line = f.outline(.006, toe=.010); so = .52 * f.L; V = arch(f, line, so, 9, over=.007, box=.034); K.sheet(f.out(V), 0); W = wall(f, line, so + .006, .062 if g == 'male' else .054, tight=.006, dip=.006, rise=.006, meet=V[0]); K.sheet(f.out(W), 0); K.sheet(f.out(W - (W - W.mean(0, keepdims=True)) * [.05, .08, 0]), 3, flip='in'); opening(K, f, W, 0, .0026); B = arch(f, line, so + .012, so + .036, 4, over=.0098, end=False); B = B + (B - B.mean(1, keepdims=True)) * [0, .02, 0]; K.sheet(f.out(B), 0, flip=True, both=.002); m = B[1:3, 6]; K.box(f.out(m.mean(0) + [0, 0, .0018]), (.020, .003, .012), 2); sole(K, f, f.outline(.010, toe=.010), .020, 1, heel=.027, step=.28, flare=.002); return K.mirror()


@make('shoes', lift=.025)
def derby(g):
    """Leather lace-ups for the office."""
    f = foot(g); K = Kit(); line = f.outline(.003, toe=.022); so = .47 * f.L; V = arch(f, line, so - .008, 9, over=.006, box=.030); K.sheet(f.out(V), 0); W = wall(f, line, so + .008, .070 if g == 'male' else .060, tight=.007, rise=.004, meet=V[0]); K.sheet(f.out(W), 0); K.sheet(f.out(W - (W - W.mean(0, keepdims=True)) * [.05, .08, 0]), 3, flip='in'); opening(K, f, W, 0, .0024); tongue(K, f, V, .07, 0, long_=.022); laces(K, f, V, np.linspace(so + .004, so + .038, 3), half=.012, r=.0016); a = V[-6:-4].copy(); a[..., 2] += .0008; K.sheet(f.out(a), 0); sole(K, f, f.outline(.006, toe=.022), .011, 1, up=.006, heel=.025, step=.27, flare=.001); return K.mirror()


@make('shoes', lift=.026, bare=True)
def slides(g):
    f = foot(g); K = Kit(); line = f.outline(.008, toe=.008); sole(K, f, line, .020, 1, up=.005, heel=.026, flare=.002); B = arch(f, line, .50 * f.L, .80 * f.L, 7, over=.0035, end=False, low=-.004); K.sheet(f.out(B), 0, flip=True, both=.004); e = B[[0, -1]]; [K.rope(f.out(q), .0022, 0, 5) for q in e]; s = B[2:5].copy(); s[..., 2] += .0010; K.sheet(f.out(s[:, 3:-3]), 2); return K.mirror()


@make('shoes', lift=.028, bare=True)
def slides_buckle(g):
    """Two straps with buckles on a moulded cork-like sole."""
    f = foot(g); K = Kit(); line = f.outline(.007, toe=.006); sole(K, f, line, .022, 1, up=.007, heel=.028, flare=.001)
    for a, b in ((.44, .58), (.64, .80)): B = arch(f, line, a * f.L, b * f.L, 5, over=.0035, end=False, low=-.002); K.sheet(f.out(B), 0, flip=True, both=.0035); m = B[2, -4]; K.box(f.out(m + [0, .003, .002]), (.018, .016, .005), 2)
    return K.mirror()


@make('shoes', lift=.013, bare=True)
def pam(g):
    """Palm slippers: one wide leather band on a flat leather sole."""
    f = foot(g); K = Kit(); line = f.outline(.007, toe=.012); sole(K, f, line, .009, 1, up=.004, heel=.013, step=.24, flare=.000); B = arch(f, line, .47 * f.L, .80 * f.L, 8, over=.0035, end=False, low=-.002); K.sheet(f.out(B), 0, flip=True, both=.0032); q = B[3:5].copy(); q[..., 2] += .0014; K.sheet(f.out(q), 2); [K.rope(f.out(B[k]), .0014, 0, 5) for k in (0, -1)]; return K.mirror()


@make('shoes', lift=.013, bare=True)
def pam_cross(g):
    """Palm slippers with two crossed bands."""
    f = foot(g); K = Kit(); line = f.outline(.007, toe=.010); sole(K, f, line, .009, 1, up=.004, heel=.013, step=.24, flare=.000); B = arch(f, line, .44 * f.L, .84 * f.L, 15, 21, over=.0035, end=False, low=-.002); u = np.linspace(0, 1, 21)
    for lay, (p, q) in enumerate(((.05, .62), (.62, .05))):
        X = np.stack([[np.array([np.interp((p + (q - p) * w + .33 * k) * 14, np.arange(15), B[:, j, a]) for a in range(3)]) for j, w in enumerate(u)] for k in np.linspace(0, 1, 5)]); X[..., 2] += .0016 * lay; K.sheet(f.out(X), 0, flip=True, both=.003)
    return K.mirror()


@make('shoes', lift=.026, bare=True)
def clogs(g):
    """Foam clogs with holes over the toes and a strap behind."""
    f = foot(g); K = Kit(); line = f.outline(.012, toe=.008); so = .46 * f.L; V = arch(f, line, so, 9, over=.011, box=.048, square=.72); K.sheet(f.out(V), 0, flip=True, both=.004); W = wall(f, line, so + .004, .026, m=3, tight=.012, dip=0, bulge=.002); K.sheet(f.out(W), 0, both=.003); opening(K, f, W, 0, .0028); K.rope(f.out(V[0]), .0030, 0, 5); sole(K, f, f.outline(.013, toe=.008), .022, 0, heel=.026, flare=.003); from scipy.interpolate import griddata
    P = V.reshape(-1, 3); c = V[:, 6, 1]; hole = [(a, b) for i, a in enumerate(np.linspace(so + .022, f.L * .93, 5)) for b in (np.array([-.024, -.008, .008, .024]) + (.008 if i % 2 else 0) if a < f.L * .88 else np.array([-.012, .004]))]; y = griddata(P[:, :2], P[:, 2], np.array([(a, np.interp(a, V[:, 0, 0], c) + b) for a, b in hole]))
    for (a, b), h in zip(hole, y):
        if np.isfinite(h): K.blob(f.out(np.array([a, np.interp(a, V[:, 0, 0], c) + b, h + .0006])), (.0040, .0016, .0040), 3, 3)
    S = wall(f, line, so, .062, n=21, m=3, tight=.007, dip=0, bulge=0)[:, -1]; S[:, 2] = .026 + .034 * smooth(so * .95, .02, S[:, 0]); o = S - S.mean(0); o[:, 2] = 0; K.rope(f.out(S), .0022, 1, flat=(o @ np.stack([f.d, f.o, [0, 1, 0]]), .0065)); return K.mirror()


@make('shoes', 'f', lift=.016, bare=True)
def sandals(g):
    f = foot(g); K = Kit(); line = f.outline(.005, toe=.005); sole(K, f, line, .010, 1, up=.004, heel=.016, step=.25, flare=.000)
    for a, b in ((.78, .82), (.62, .66)): B = arch(f, line, a * f.L, b * f.L, 3, over=.003, end=False, low=-.001); K.sheet(f.out(B), 0, flip=True, both=.0022)
    ankle(K, f, .072, .0045); W = wall(f, line, .30 * f.L, .060, m=5, tight=.004, dip=0, bulge=.001); K.sheet(f.out(W[10:20]), 0, both=.002); return K.mirror()


def ankle(K, f, y, half, slot=0, buckle=2):
    a = f.q[np.abs(f.q[:, 2] - y) < .012][:, :2]; T = shapely.convex_hull(shapely.MultiPoint(a)).buffer(.003); e = np.array([T.exterior.interpolate(k, True).coords[0] for k in np.linspace(0, 1, 25)]); o = e - e[:-1].mean(0); K.rope(f.out(np.c_[e, np.full(25, y)]), .0020, slot, flat=((np.c_[o, np.zeros(25)]) @ np.stack([f.d, f.o, [0, 1, 0]]) * -1, half), closed=True); i = np.argmax(e[:, 1]); K.box(f.out(np.array([*e[i], y])), (.004, .012, .010), buckle)


@make('shoes', 'f', lift=.034)
def mary_jane(g):
    f = foot(g); K = Kit(); line = f.outline(.003, toe=.008); so = .66 * f.L; V = arch(f, line, so, 9, over=.004, box=.027); K.sheet(f.out(V), 0); W = wall(f, line, so + .004, .046, tight=.004, dip=.020, bulge=.002, rise=.004, meet=V[0]); K.sheet(f.out(W), 0); K.sheet(f.out(W - (W - W.mean(0, keepdims=True)) * [.04, .06, 0]), 3, flip='in'); opening(K, f, W, 0, .0020); K.rope(f.out(V[0]), .0020, 0, 5); B = arch(f, line, .46 * f.L, .52 * f.L, 3, over=.0035, end=False, low=.02); K.sheet(f.out(B), 0, flip=True, both=.002); K.box(f.out(B[1, -3] + [0, .002, 0]), (.010, .009, .004), 2); sole(K, f, f.outline(.006, toe=.008), .016, 1, up=.005, heel=.034, step=.24, flare=.001); return K.mirror()


@make('shoes', 'f', lift=.012)
def flats(g): f = foot(g); K = Kit(); line = f.outline(.002, toe=.010); so = .70 * f.L; V = arch(f, line, so, 9, over=.0035, box=.023); K.sheet(f.out(V), 0); W = wall(f, line, so + .004, .044, tight=.003, dip=.022, bulge=.001, rise=.004, meet=V[0]); K.sheet(f.out(W), 0); K.sheet(f.out(W - (W - W.mean(0, keepdims=True)) * [.03, .05, 0]), 3, flip='in'); opening(K, f, W, 0, .0018); K.rope(f.out(V[0]), .0018, 0, 5); p = V[0, 6]; [K.blob(f.out(p + [.004, sx * .007, .001]), (.004, .0025, .007), 2, 4) for sx in (1, -1)]; sole(K, f, f.outline(.004, toe=.010), .006, 1, up=.003, heel=.012, step=.24, flare=0); return K.mirror()


@make('socks')
def socks(g):
    """Crew socks: the foot and shin themselves, a little larger."""
    p = body.figure(g)[:BODY].copy(); q = skin.Q; W = W22[:BODY][:, [BI[f'{b}.{s}'] for b in ('foot', 'toe', 'shin') for s in 'LR']].sum(1); hi = .205 if g == 'male' else .19; q = q[(W[q] > .5).all(1) & (p[q][..., 1] < hi).all(1)]
    for _ in range(26): p += np.where((p[:, 1] < .075)[:, None], (body.AVG @ p - p) * .5, 0)  # one toe box instead of five toes
    n = mh.normals(p, body.TRI); p = p + n * .0024; u, t = np.unique(mh.tris(q), return_inverse=True); K = Kit(); K.add(p[u], t.reshape(-1, 3), 0, n[u]); return K


# ------------------------------------------------------------------ the head
@lru_cache(None)
def skull(g):
    """How far the head reaches from its middle in every direction, without the ears: a function of azimuth (0 front, left positive) and height angle."""
    p = faces.head(g)[:BODY]; n = mh.normals(p, body.TRI); t = body.TRI; f = np.zeros(BODY, bool); f[skin.Q[skin.ISL == 0]] = True; c = scalp.CENTRE[g]; m = f & (np.abs(p[:, 0]) < .0795); d = p[m] - c; r = np.linalg.norm(d, axis=1); az, el = np.arctan2(d[:, 0], d[:, 2]), np.arcsin(d[:, 1] / r); A, E = np.radians(np.arange(-180, 181, 5)), np.radians(np.arange(-60, 91, 5)); u = d / r[:, None]; tree = cKDTree(u); G = np.stack(np.meshgrid(A, E, indexing='ij'), -1); v = np.stack([np.sin(G[..., 0]) * np.cos(G[..., 1]), np.sin(G[..., 1]), np.cos(G[..., 0]) * np.cos(G[..., 1])], -1); q, i = tree.query(v, k=6); w = 1 / (q + .02) ** 2; R = (r[i] * w).sum(-1) / w.sum(-1); R[-1] = R[0]; R = nd.gaussian_filter(R, (1.2, .8), mode=('wrap', 'nearest')); return RegularGridInterpolator((A, E), R, bounds_error=False, fill_value=None), c


def dome(g, az, el, room): f, c = skull(g); az = (np.asarray(az) + np.pi) % (2 * np.pi) - np.pi; r = f(np.stack([az, el], -1)) + room; return c + np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1) * r[..., None]


def clear(g, X, room):
    """Points moved out from the middle of the head until they are `room` off it."""
    f, c = skull(g); d = X - c; r = np.linalg.norm(d, axis=-1); need = f(np.stack([np.arctan2(d[..., 0], d[..., 2]), np.arcsin(np.clip(d[..., 1] / r, -1, 1))], -1)) + room; return c + d * (np.maximum(r, need) / r)[..., None]


def brim_line(az, front, back): return np.radians(front + (back - front) * (.5 - .5 * np.cos(az)))


def shell(K, g, front, back, room, top=None, slot=0, n=37, m=9, turn=0.0, inside=True):
    """A covering from a line round the head (heights in degrees above the middle, front and back) to the crown. `room(az, v)`: metres off the head. `top(az, v)`: extra height."""
    az = np.linspace(-np.pi, np.pi, n); v = np.linspace(0, 1, m); lo = brim_line(az, front, back); E = lo[:, None] + (np.pi / 2 - lo[:, None]) * v[None]; A = np.repeat(az[:, None], m, 1); X = dome(g, A, E, room(A, v[None] + 0 * A)); X[..., 1] += 0 if top is None else top(A, v[None] + 0 * A); X = X if not turn else rot(X, scalp.CENTRE[g], turn); K.sheet(X, slot, closed=True, bone='head', both=.003 if inside else 0); return X


def rot(X, c, a, axis=1): R = np.eye(3); i, j = [(1, 2), (2, 0), (0, 1)][axis]; ca, sa = np.cos(np.radians(a)), np.sin(np.radians(a)); R[i, i] = R[j, j] = ca; R[i, j], R[j, i] = -sa, sa; return (X - c) @ R.T + c


def ring(K, X, r, slot, half=None): K.rope(X, r, slot, 6, closed=True, bone='head', flat=None if half is None else (X - X.mean(0), half))


LOW = {'male': (28, -16), 'female': (27, -20)}


def cap_(g, turn=0.0, slot2=1):
    K = Kit(); a, b = LOW[g]; X = shell(K, g, a, b + 4, lambda az, v: .010 + .012 * np.sin(np.pi * np.clip(v * 1.05, 0, 1)) ** .8, lambda az, v: .010 * np.sin(np.pi / 2 * v), turn=turn, m=8); ring(K, X[:, 0], .0022, 0); c = scalp.CENTRE[g]; f, _ = skull(g); w = np.linspace(-1, 1, 13); az = w * np.radians(52); base = dome(g, az, brim_line(az, a, b + 4), .011); out = np.linspace(0, 1, 5); d = np.array([0, -.18, 1.0]); d /= np.linalg.norm(d); L = .078 * np.sqrt(np.clip(1 - (np.abs(w) / 1.02) ** 2.6, 0, 1)); B = base[:, None] + d * (L[:, None] * out[None])[..., None]; B[..., 1] -= (.020 * (w[:, None] ** 2) * (out[None] ** .8)); B[..., 0] *= (1 - .04 * out[None]); B = B if not turn else rot(B, c, turn); K.sheet(B, slot2, bone='head', both=.0028); K.rope(B[:, -1], .0018, slot2, 5, bone='head'); K.blob(X[0, -1] + [0, .001, 0], (.007, .003, .007), slot2, 4, 'head'); return K


@make('hat', over='flat')
def cap(g): return cap_(g)


@make('hat', over='flat')
def cap_back(g): return cap_(g, 180.0)


@make('hat', over='flat')
def bucket(g):
    K = Kit(); a, b = LOW[g]; X = shell(K, g, a - 2, b + 6, lambda az, v: .013 + .010 * np.sin(np.pi * v), lambda az, v: .012 * smooth(.3, .8, v), m=8); e = X[:, 0]; o = e - e.mean(0); o[:, 1] = 0; o /= np.linalg.norm(o, axis=1, keepdims=True); v = np.linspace(0, 1, 5); B = e[:, None] + o[:, None] * (.046 * v)[None, :, None] - np.array([0, 1.0, 0]) * (.042 * v ** 1.1)[None, :, None]; K.sheet(B, 0, closed=True, flip=True, bone='head', both=.002); ring(K, X[:, 0], .0016, 1); ring(K, B[:, -1], .0016, 0); return K


@make('hat', over='flat')
def beanie(g):
    K = Kit(); a, b = LOW[g]; X = shell(K, g, a - 1, b + 8, lambda az, v: .010 + .012 * np.sin(np.pi * v) + .0015 * np.cos(az * 28) * (1 - v), lambda az, v: .020 * smooth(.45, 1, v), n=57, m=8); v = np.linspace(0, 1, 4); az = np.linspace(-np.pi, np.pi, 57); B = np.stack([dome(g, az, brim_line(az, a - 2, b + 6) + np.radians(24) * k, .0145 + .003 * np.sin(np.pi * k) + .0014 * np.cos(az * 28)) for k in v], 1); K.sheet(B, 1, closed=True, bone='head', both=.004); return K


@make('hat', 'm', over='flat')
def fila(g):
    """The soft Yoruba cap, its top folded to one side."""
    K = Kit(); a, b = LOW[g]; az = np.linspace(-np.pi, np.pi, 41); v = np.linspace(0, 1, 13); base = dome(g, az, brim_line(az, a + 1, b + 14), .008); c = base.mean(0); H = .125; X = np.stack([base + [0, H * k, 0] for k in v], 1); shut = smooth(.42, 1.0, v)[None]; X[..., 0] = c[0] + (X[..., 0] - c[0]) * (1 - shut); X[..., 2] = c[2] + (X[..., 2] - c[2]) * (1 - .22 * shut); X[..., 1] += .010 * np.sin(np.pi * v)[None] * np.cos(az)[:, None]
    h = smooth(.30, 1.0, v)[None]; X[..., 0] -= .080 * h ** 1.3; X[..., 1] -= .052 * h ** 1.6 + .006 * np.sin(az * 3)[:, None] * h; X[..., 2] -= .010 * h; K.sheet(clear(g, X, .009), 0, closed=True, bone='head', both=.002); ring(K, base, .0020, 1); return K


@make('hat', 'm', over='flat')
def kufi(g): K = Kit(); a, b = LOW[g]; az = np.linspace(-np.pi, np.pi, 41); base = dome(g, az, brim_line(az, a + 6, b + 22), .006); c = base.mean(0); X = np.stack([base + [0, .062 * k, 0] - (base - c) * [.04 * k, 0, .04 * k] for k in np.linspace(0, 1, 4)], 1); X[..., 1] = X[..., 1] * .55 + (base[:, None, 1].mean() + .062 * np.linspace(0, 1, 4)[None]) * .45; K.sheet(X, 0, closed=True, bone='head', both=.002); T = np.stack([X[:, -1] * (1 - k) + (X[:, -1].mean(0) + [0, .010 * k, 0]) * k for k in np.linspace(0, 1, 4)], 1); K.sheet(T, 0, closed=True, bone='head'); ring(K, X[:, 1], .0012, 1, .010); return K


@make('hat', 'f', over='flat')
def bonnet(g):
    """A satin bonnet for the hostel."""
    K = Kit(); X = shell(K, g, 27, -26, lambda az, v: .008 + .046 * np.sin(np.pi * np.clip(v * .92 + .02, 0, 1)) ** .7 * (1 + .06 * np.cos(az * 13) * (1 - v)), lambda az, v: .012 * v, n=53, m=9); az = np.linspace(-np.pi, np.pi, 53); B = np.stack([dome(g, az, brim_line(az, 26 + k * 9, -27 + k * 9), .0085) for k in np.linspace(0, 1, 3)], 1); K.sheet(B, 1, closed=True, bone='head', both=.003); return K


@make('hat', 'f', over='flat')
def turban(g):
    """A scarf wound round the head and knotted in front."""
    K = Kit(); wrap = lambda az, v: .010 + .020 * np.sin(np.pi * v) ** .8 + .0030 * np.sin(v * 22 + np.abs(az) * 2.2) * (1 - v ** 4); X = shell(K, g, 29, -24, wrap, lambda az, v: .012 * v, n=49, m=17); k = dome(g, np.array([0.0]), np.radians(np.array([44.0])), .026)[0]; K.blob(k, (.026, .020, .016), 0, 7, 'head'); [K.blob(k + [sx * .024, .004, -.004], (.020, .012, .010), 0, 5, 'head', rot(np.eye(3), np.zeros(3), sx * 24, 2)) for sx in (1, -1)]; return K


@make('hat', 'f', over='flat')
def gele(g):
    """The stiff head-tie for parties: wide pleats fanning up and out, wound over one another."""
    K = Kit(); az = np.linspace(-np.pi, np.pi, 73); shell(K, g, 30, -18, lambda a, v: .012 + 0 * v, n=37, m=8); v = np.linspace(0, 1, 8)
    for i, (tilt, rise, out, off) in enumerate(((-13, .070, .052, .012), (9, .085, .070, .015), (-4, .100, .088, .018))):
        base = dome(g, az, brim_line(az, 33 + i * 3, 0 + i * 8), off); o = base - base.mean(0); o[:, 1] = 0; o /= np.linalg.norm(o, axis=1, keepdims=True); front = .55 + .45 * np.cos(az * .5) ** 2; p = .0042 * np.abs(np.sin(az * 9 + i)) * v[:, None]; X = np.stack([base + o * (out * k ** 1.5 * front + p[j])[:, None] + np.outer(rise * k * (.65 + .35 * front) * (1 + .10 * np.sin(az * 2 + i)), [0, 1, 0]) for j, k in enumerate(v)], 1); X = rot(X, base.mean(0), tilt, 2); K.sheet(X, 0, closed=True, bone='head', both=.0016); K.rope(X[:, -1], .0014, 1, 4, bone='head')
    shell(K, g, 34, 6, lambda a, v: .016 + .050 * np.sin(np.pi * v) ** .8 + .0050 * np.sin(a * 11 + v * 5) * (1 - v), lambda a, v: .034 * smooth(0, .6, v), n=73, m=9, inside=False); return K


@make('hat', 'f', over=None)
def headband(g): K = Kit(); az = np.linspace(-np.pi, np.pi, 45); X = np.stack([dome(g, az, brim_line(az, 40 + d, -30 + d * .4), .010 + .003 * np.sin(np.pi * k)) for k, d in zip(np.linspace(0, 1, 4), (0, 8, 16, 24))], 1); K.sheet(X, 0, closed=True, bone='head', both=.002); return K


# ------------------------------------------------------------------ face, ears, neck, wrists
def eye_of(g): p = faces.head(g)[:BODY]; i = faces._loops(); a, b = p[i[0]], p[i[1]]; return a.mean(0), p


def glasses_(g, w=.0235, h=.0195, power=.75, thick=.0016, lens=None, up=False, rim=True):
    K = Kit(); e, p = eye_of(g); s = {'male': 1.05, 'female': 1.0}[g]; w *= s; h *= s; c = np.array([.0325 * s, e[1] - .001, p[(np.abs(p[:, 0]) < .055) & (np.abs(p[:, 1] - e[1]) < .02), 2].max() + .004]); a = np.linspace(0, 2 * np.pi, 25); f = lambda v: np.sign(v) * np.abs(v) ** power; R = np.stack([c[0] + w * f(np.cos(a)), c[1] + h * f(np.sin(a)), c[2] - .010 * ((c[0] + w * f(np.cos(a))) / .06) ** 2], 1); K.rope(R, thick, 0, 6, closed=True, bone='head')
    if lens is not None: K.add(np.r_[R[:-1], [R[:-1].mean(0) + [0, 0, .0012]]], np.array([[i, (i + 1) % 24, 24] for i in range(24)]), lens, bone='head')
    ear = p[skin_head() & (p[:, 0] > .062) & (np.abs(p[:, 2] - scalp.CENTRE[g][2]) < .05)]; er = ear[ear[:, 0].argmax()]; x1 = c[0] + w; h0 = np.array([x1, c[1] + h * .45, c[2] - .010 * (x1 / .06) ** 2]); T = np.array([h0, h0 + [.004, 0, -.006], [er[0] - .004, c[1] + h * .30, e[2] - .060], [er[0] - .004, c[1] + h * .10, scalp.CENTRE[g][2] - .006], [er[0] - .006, c[1] - .018, scalp.CENTRE[g][2] - .022]]); K.rope(T, np.array([.0018, .0016, .0014, .0013, .0011]) * (thick / .0016) ** .5, 0, 5, bone='head'); K.mirror(); K.rope(np.array([[-c[0] + w * .96, c[1] + .004, c[2] - .0005], [0, c[1] + .0075, c[2] + .002], [c[0] - w * .96, c[1] + .004, c[2] - .0005]]), thick, 0, 6, bone='head')
    if up: K.x = [rot(x, scalp.CENTRE[g] + [0, .005, 0], -42, 0) + [0, .004, .004] for x in K.x]; K.n = [rot(n, np.zeros(3), -42, 0) for n in K.n]
    return K


@make('eyes')
def glasses(g): return glasses_(g, power=.80)


@make('eyes')
def glasses_round(g): return glasses_(g, .0225, .0215, 1.0, .0012)


@make('eyes')
def shades(g): return glasses_(g, .0265, .0205, .70, .0020, 1)


@make('eyes')
def shades_slim(g): return glasses_(g, .0260, .0125, .85, .0014, 1)


@make('eyes', 'f')
def shades_up(g): return glasses_(g, .0270, .0230, .80, .0018, 1, up=True)


def lobe(g): p = faces.head(g)[:BODY]; m = (p[:, 0] > .058) & (p[:, 1] > scalp.CENTRE[g][1] - .085) & (np.abs(p[:, 2] - scalp.CENTRE[g][2]) < .04) & (skin_head()); q = p[m & (p[:, 0] > .064)]; return q[q[:, 1].argmin()]


def skin_head(): f = np.zeros(BODY, bool); f[skin.Q[skin.ISL == 0]] = True; return f


@make('ears')
def studs(g): K = Kit(); q = lobe(g); K.blob(q + [.0032, .0045, .002], (.0026, .0036, .0036), 2, 4, 'head'); return K.mirror()


@make('ears', 'f')
def hoops(g): K = Kit(); q = lobe(g); a = np.linspace(0, 2 * np.pi, 21); r = .016; K.rope(q + [.0025, .004 - r, .002] + np.stack([.004 * np.sin(a), r * np.cos(a), r * np.sin(a)], 1), .0011, 2, 5, closed=True, bone='head'); return K.mirror()


@make('ears', 'f')
def drops(g): K = Kit(); q = lobe(g) + [.0028, .003, .002]; K.rope(np.array([q, q - [0, .012, 0], q - [0, .022, 0]]), .0006, 2, 4, bone='head'); K.blob(q - [0, .028, 0], (.0030, .0070, .0052), 2, 5, 'head'); return K.mirror()


def necklace(g, drop, gap, half=.058, n=41):
    """A line round the neck that hangs `drop` metres below the pit of the neck, lying on what is worn."""
    hp = landmarks(g)['hps']; t = np.linspace(-np.pi, np.pi, n); f = (np.cos(t) * .5 + .5); y = hp[1] + .006 - (.044 + drop) * f ** 2.2; x = half * np.sin(t) * (1 - .15 * f); z = np.where(np.abs(t) < np.pi / 2, hp[2] + .20, hp[2] - .20) * np.abs(np.cos(t)) + hp[2] * (1 - np.abs(np.cos(t))); X = np.stack([x, y, z], 1); go = np.ones(n, bool); c = np.stack([0 * t, y, np.full(n, hp[2])], 1); d = c - X; d /= np.linalg.norm(d, axis=1, keepdims=True)
    for _ in range(110): q, _n = field(g, X); go &= q > gap; X[go] += d[go] * .002
    X[-1] = X[0]; X = outside(g, X, gap); m = n // 2
    for q in (range(m // 2, m + 1), range(n - 1 - m // 2, m - 1, -1)):  # below the fullest part of the chest it hangs straight
        z = -9.0
        for i in q: z = max(z, X[i, 2]); X[i, 2] = z
    from tailor import spaced
    return spaced(X, n)[0]


@make('neck')
def chain(g): K = Kit(); K.rope(necklace(g, .035, .010), .0018, 2, 5, closed=True); return K


@make('neck')
def chain_cross(g): K = Kit(); X = necklace(g, .085, .013); K.rope(X, .0011, 2, 4, closed=True); m = X[len(X) // 2]; K.box(m + [0, -.016, .003], (.0040, .030, .0030), 2, 'spine3'); K.box(m + [0, -.011, .003], (.018, .0040, .0030), 2, 'spine3'); return K


@make('neck')
def beads(g):
    K = Kit(); X = necklace(g, .030, .012, n=49)
    for i, p in enumerate(X[:-1]): K.blob(p, .0052, i % 2, 3)
    return K


@make('neck')
def beads_long(g):
    """Coral beads worn with native dress."""
    K = Kit()
    for d, r in ((.060, .0052), (.105, .0060)):
        X = necklace(g, d, .020, n=57)
        for p in X[:-1]: K.blob(p, (r, r * .95, r), 0, 3)
    return K


@make('neck')
def lanyard(g):
    """A ribbon with an identity card."""
    K = Kit(); X = necklace(g, .245 if g == 'male' else .215, .017, .074, 45); hp = landmarks(g)['hps']; o = X - [0, 0, hp[2]]; o[:, 1] = 0; m = X[len(X) // 2]; K.rope(X, .0012, 0, flat=(o + [0, .02, 0], .0075), closed=True); m = m + [0, 0, .030]; K.x[-1][:, 2] += .030 * smooth(hp[1] - .05, m[1], K.x[-1][:, 1]) * (K.x[-1][:, 2] > hp[2]); K.box(m + [0, -.016, .002], (.010, .022, .004), 2, 'spine2'); K.box(m + [0, -.072, .001], (.058, .088, .0024), 1, 'spine2'); K.box(m + [0, -.046, .0026], (.058, .020, .0008), 0, 'spine2'); K.box(m + [-.012, -.080, .0026], (.022, .028, .0008), 3, 'spine2'); [K.box(m + [.014, -.070 - .012 * k, .0026], (.022, .0035, .0008), 3, 'spine2') for k in range(3)]; return K


@make('neck')
def towel(g):
    """A small towel round the neck, as drivers and traders wear it."""
    K = Kit(); hp = landmarks(g)['hps']; t = np.linspace(-1, 1, 33); s = np.abs(t); y = hp[1] + .022 - .30 * np.clip(s - .30, 0, 1) ** 1.15 / .7 ** 1.15; x = np.sign(t) * (.030 + .055 * np.sin(np.clip(s / .32, 0, 1) * np.pi / 2) + .012 * np.clip(s - .4, 0, 1)); z = np.where(s < .30, hp[2] - .075 * np.cos(s / .30 * np.pi / 2), hp[2] + .20); X = np.stack([x, y, z], 1); go = s >= .30
    for _ in range(90): q, _n = field(g, X); go &= q > .022; X[go, 2] -= .002
    for k in range(6): X[1:-1] = (X[:-2] + 2 * X[1:-1] + X[2:]) / 4
    X = outside(g, X, .020); _, N = field(g, X); K.rope(X, .010, 0, flat=(N, .042)); 
    for k in (1, 3, 29, 31): d = X[min(k + 1, 32)] - X[k]; K.rope(np.stack([X[k] + N[k] * .0105, X[k] + d * .35 + N[k] * .0105]), .0008, 1, flat=(np.stack([N[k]] * 2), .042))
    return K


@make('neck')
def headphones(g):
    """Headphones resting round the neck."""
    K = Kit(); hp = landmarks(g)['hps']; c = np.array([0, hp[1] + .012, hp[2] + .012]); a = np.linspace(np.radians(35), np.radians(325), 25); X = c + np.stack([.082 * np.sin(a), .010 * np.cos(a * .5) - .012 * np.cos(a), .080 * np.cos(a)], 1); X = outside(g, X, .016); K.rope(X, .0062, 0, 7)
    for e, q in ((X[0], X[1]), (X[-1], X[-2])): d = e - q; d /= np.linalg.norm(d); K.blob(e + d * .020, (.030, .034, .019), 0, 8); K.blob(e + d * .022 + [0, 0, .010], (.024, .027, .014), 1, 7)
    return K


def bangle(g, up, room, n=25, side='L'):
    J = body.pose(g).J; a, b = J[BI[f'forearm.{side}']], J[BI[f'hand.{side}']]; d = (b - a) / np.linalg.norm(b - a); c = b - d * up; u = np.cross(d, [0, 0, 1.0]); u /= np.linalg.norm(u); v = np.cross(d, u); p = body.figure(g)[:BODY]; q = p[np.abs((p - c) @ d) < .010]; q = q[np.linalg.norm(q - c, axis=1) < .06]; H = shapely.convex_hull(shapely.MultiPoint(np.stack([(q - c) @ u, (q - c) @ v], 1))).buffer(room); e = np.array([H.exterior.interpolate(k, True).coords[0] for k in np.linspace(0, 1, n)]); return c + e[:, :1] * u + e[:, 1:] * v, c, d


@make('wrist')
def watch(g):
    K = Kit(); X, c, d = bangle(g, .028, .002); K.rope(X, .0022, 0, closed=True, flat=(X - c, .0085)); o = X - c; i = np.argmax(o[:, 0] * .8 - o[:, 2] * .3 + o[:, 1] * 0); n = o[i] / np.linalg.norm(o[i]); w = np.cross(d, n); R = np.stack([w, n, d]); r = .017 if g == 'male' else .0135; K.blob(X[i] + n * .003, (r, .0052, r), 2, 8, None, R, .9); K.blob(X[i] + n * .0052, (r * .84, .0040, r * .84), 1, 8, None, R, .9); return K


@make('wrist')
def bracelet(g): K = Kit(); X, c, d = bangle(g, .030, .003); K.rope(X, .0018, 2, 5, closed=True); return K


@make('wrist')
def wrist_beads(g):
    K = Kit(); X, c, d = bangle(g, .030, .004, 23, 'R')
    for i, p in enumerate(X[:-1]): K.blob(p, .0046, i % 2, 3)
    return K


@make('hip', 'm')
def jean_chain(g):
    """A chain from the front belt loop to the back pocket."""
    K = Kit(); J = body.pose(g).J; y = J[BI['thigh.L'], 1] + .075; t = np.linspace(0, 1, 21); a = np.radians(28 + 95 * t); c = np.array([0, 0, J[BI['hips'], 2]]); X = c + np.stack([.21 * np.sin(a), y - .125 * np.sin(np.pi * t) ** .9, .19 * np.cos(a)], 1); X = outside(g, X, .016); K.rope(X, .0022, 2, 5); return K
