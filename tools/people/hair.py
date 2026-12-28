"""Hair: plaits along the scalp, hanging braids and twists, wigs, afros, buns and clipped cuts.

A style is geometry (three levels of detail) plus a painted scalp (scalp.py). Geometry uses a few shared pictures of hair (`tiles`),
whose fourth channel is where hair is and where one sees through. Rows are drawn on the scalp's round chart: x to the left ear, y to the forehead, radius 1 = the chart's rim."""
import numpy as np
from functools import lru_cache
from numba import njit
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree
import body, drape, faces, mh, scalp, skin
from bake import ao, simplify
from mh import BI, BODY, smooth
from skin import noise

TILES = ('strands', 'waves', 'curls', 'plait', 'twist', 'loc', 'coil', 'fluff')


# ------------------------------------------------------------------ pictures
def tiles(N=512):
    """The shared pictures, each N x N x 4: normal x, normal y, shade, where there is hair."""
    rng = np.random.default_rng(7); yy, xx = np.mgrid[0:N, 0:N]; u, v = (xx + .5) / N, (yy + .5) / N; import scipy.ndimage as nd
    def pic(h, shade, a, k=1.0): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / 2 * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / 2 * k; n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return np.round(np.clip(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(shade, 0, 1.25) / 1.25, a]), 0, 1) * 255).astype(np.uint8)
    def lines(freq, bend=None, stretch=14):
        w = nd.gaussian_filter(rng.normal(size=(N, N)), (stretch, 512 / freq / 5), mode='wrap'); w /= w.std()
        if bend is not None: i = (xx + bend * N) % N; w = nd.map_coordinates(w, [yy, i], order=1, mode='wrap')
        return w
    out = {}
    side = np.minimum(u, 1 - u) * 2; ends = lambda s, tip=.72: smooth(.02, .22, side + .16 * s - .10 * smooth(tip, 1, v)) * smooth(1.0, .93, v + (.11 * (1 - np.clip(s * .5 + .5, 0, 1))) * smooth(tip, 1, v) + .10 * smooth(.6, 0, side) * smooth(tip, 1, v))
    s = lines(120) * .6 + lines(260) * .4; out['strands'] = pic(s * .0030, .86 + .13 * s, ends(s), 1)
    b = .030 * np.sin(2 * np.pi * (v * 3)) ; s = lines(110, b) * .6 + lines(240, b) * .4; out['waves'] = pic(s * .0030 + .010 * np.sin(2 * np.pi * (v * 3 + .15 * np.sin(2 * np.pi * u))), .84 + .13 * s + .10 * np.cos(2 * np.pi * v * 3), ends(s), 1)
    # curls: rows of rings, seen from outside
    h = np.zeros((N, N)); a = np.zeros((N, N))
    for k in range(260):
        cx, cy, r = rng.random(), rng.random(), rng.uniform(.030, .055); dx = (u - cx + .5) % 1 - .5; dy = (v - cy + .5) % 1 - .5; an = np.arctan2(dy, dx); d = np.hypot(dx, dy * .85); ring = np.exp(-((d - r * (.75 + .1 * np.sin(an * 2 + k))) / (r * .26)) ** 2); top = ring * (.5 + .5 * rng.random()); h = np.maximum(h, top); a = np.maximum(a, ring)
    t = lines(200, None, 3); out['curls'] = pic(h * .018 + t * .0012, .55 + .55 * h + .05 * t, np.clip(a * 1.6, 0, 1) * np.clip(ends(t, .85) + .0, 0, 1))
    # a three-strand plait round a tube: u goes round (seen from the front at u = .5), v is one full crossing
    def lobes(n_, lean):
        h = np.zeros((N, N)); f = np.zeros((N, N))
        for side_ in (0, 1):
            for j in range(-1, 3): c = u * 2 % 1 if False else u; x = (c - (.29 if side_ == 0 else .71)); y = v - (j + (.0 if side_ == 0 else .5)); y = y + (x * lean if side_ == 0 else -x * lean); e = 1 - (x / .30) ** 2 - (y / .36) ** 2; q = np.sqrt(np.clip(e, 0, 1)); m = q > h; h = np.where(m, q, h); f = np.where(m, (x * (.55 if side_ == 0 else -.55) + y * 1.0), f)
        return h, f
    h, f = lobes(3, 1.15); g_ = np.sin(f * 2 * np.pi * 9); out['plait'] = pic(h * .16 + .0045 * g_, .30 + .78 * h ** .7 + .06 * g_, np.ones((N, N)), .9)
    x = (u * 2 + v) % 1; h = np.sqrt(np.clip(1 - ((x - .5) / .5) ** 2, 0, 1)); g_ = np.sin((u * 5 - v * 1.0) * 2 * np.pi * 4); out['twist'] = pic(h * .13 + .0035 * g_, .30 + .80 * h ** .6 + .06 * g_, np.ones((N, N)), .9)
    w = nd.gaussian_filter(rng.normal(size=(N, N)), 7, mode='wrap'); w /= w.std(); w2 = nd.gaussian_filter(rng.normal(size=(N, N)), 2, mode='wrap'); w2 /= w2.std(); out['loc'] = pic(w * .016 + w2 * .004, .74 + .13 * w + .07 * w2, np.ones((N, N)), .9)
    # coils for afros: how far each spot of hair reaches (for stacked shells)
    h = np.zeros((N, N)); M = 1500
    for k in range(M):
        cx, cy, r = rng.random() * N, rng.random() * N, N * rng.uniform(.008, .017); x0, y0 = int(cx - 2 * r), int(cy - 2 * r); s_ = int(4 * r) + 2; X, Y = np.meshgrid(np.arange(x0, x0 + s_), np.arange(y0, y0 + s_)); d = np.hypot(X - cx, Y - cy); q = np.exp(-((d - r * .62) / (r * .42)) ** 2) * (.35 + .65 * rng.random()); i, j = Y % N, X % N; h[i, j] = np.maximum(h[i, j], q)
    fl = nd.gaussian_filter(rng.normal(size=(N, N)), 1.2, mode='wrap'); fl /= fl.std(); reach = np.clip(h * .85 + .12 * fl + .12, 0, 1); out['coil'] = pic(h * .014, .50 + .62 * h, reach)
    w = nd.gaussian_filter(rng.normal(size=(N, N)), (5, 3), mode='wrap'); w /= w.std(); x = (u * 2 + v) % 1; h = np.sqrt(np.clip(1 - ((x - .5) / .5) ** 2, 0, 1)); out['fluff'] = pic(h * .09 + w * .010, .42 + .60 * h ** .7 + .10 * w, np.ones((N, N)), .9)
    from pathlib import Path; Z = np.load(Path(__file__).resolve().parent / 'plotted' / 'tiles.npz'); out.update({k: Z[k] for k in ('plait', 'twist', 'curls')})  # taken from full plaits, twists and ringlets (plotted/tiles.py)
    return out


# ------------------------------------------------------------------ the head as a chart
@lru_cache(None)
def _chart(g):
    p = faces.head(g)[:BODY]; n = mh.normals(p, body.TRI); f = np.zeros(BODY, bool); f[skin.Q[skin.ISL == 0]] = True; i = np.where(f & (np.abs(p[:, 0]) < .0815 if g == 'male' else f & (np.abs(p[:, 0]) < .0795)) & (scalp.inside(g, p) > (-.05 if g == 'male' else -.08)))[0]; uv = scalp.uv(g, p[i]) * 2 - 1; return LinearNDInterpolator(uv, np.c_[p[i], n[i]])


def on(g, c, lift=0.0):
    """Points (and outward normals) on the scalp for chart positions c."""
    c = np.asarray(c, float); r = _chart(g)(c); n = r[..., 3:] / np.linalg.norm(r[..., 3:], axis=-1, keepdims=True); return r[..., :3] + n * np.asarray(lift)[..., None] if np.ndim(lift) else r[..., :3] + n * lift, n


def rim(g, t, inside=.0):
    """Chart position of the hairline at angle t (degrees from the forehead, left positive), moved `inside` metres into the hair."""
    t = np.radians(np.asarray(t, float)); f = np.linspace(.15, scalp.WIDE, 260); d = np.stack([np.outer(np.sin(t), np.sin(f)), np.broadcast_to(np.cos(f), (len(t), len(f))), np.outer(np.cos(t), np.sin(f))], -1); c = np.stack([np.outer(np.sin(t), f / scalp.WIDE), np.outer(np.cos(t), f / scalp.WIDE)], -1); p, _ = on(g, c); d = np.where(np.isfinite(p[..., 0]), scalp.inside(g, p), -1); k = np.array([np.where(q > inside)[0].max() if (q > inside).any() else 0 for q in d]); return c[np.arange(len(t)), k]


# ------------------------------------------------------------------ hanging ropes
@njit(cache=True, fastmath=True)
def _hang(x, v, rest, pin, D, o, h, gap, gy, r, steps, dt, comb, stiff, face):
    N, M = x.shape[0], x.shape[1]; cell = 2.2 * r; T = 40009; head = np.empty(T, np.int64); nxt = np.empty(N * M, np.int64); g = np.zeros(3)
    for s in range(steps):
        x0 = x.copy(); push = 1.0 if s < steps * .45 else 0.0
        for i in range(N):
            for j in range(M):
                if j < pin: continue
                for k in range(3): v[i, j, k] = v[i, j, k] * .985 + (comb[i, k] * push + (-9.81 if k == 1 else 0.0)) * dt; x[i, j, k] += v[i, j, k] * dt
        for it in range(14):
            for i in range(N):
                for j in range(1, M):
                    for two in (1, 2):
                        a = j - two
                        if a < 0: continue
                        L = rest[i] * two; dx = x[i, j, 0] - x[i, a, 0]; dy = x[i, j, 1] - x[i, a, 1]; dz = x[i, j, 2] - x[i, a, 2]; d = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
                        if two == 2 and d > L * .985: continue
                        w0 = 0.0 if a < pin else 1.0; w1 = 0.0 if j < pin else 1.0; w = w0 + w1
                        if w == 0: continue
                        c = (d - L * (.985 if two == 2 else 1.0)) / d / w * (1.0 if two == 1 else stiff); x[i, a, 0] += dx * c * w0; x[i, a, 1] += dy * c * w0; x[i, a, 2] += dz * c * w0; x[i, j, 0] -= dx * c * w1; x[i, j, 1] -= dy * c * w1; x[i, j, 2] -= dz * c * w1
            if it % 4 == 3:
                head[:] = -1
                for q in range(N * M): i, j = q // M, q % M; c = (int(np.floor(x[i, j, 0] / cell)) * 73856093 ^ int(np.floor(x[i, j, 1] / cell)) * 19349663 ^ int(np.floor(x[i, j, 2] / cell)) * 83492791) % T; nxt[q] = head[c]; head[c] = q
                for q in range(N * M):
                    i, j = q // M, q % M; cx, cy, cz = int(np.floor(x[i, j, 0] / cell)), int(np.floor(x[i, j, 1] / cell)), int(np.floor(x[i, j, 2] / cell))
                    for ax in (-1, 0, 1):
                        for ay in (-1, 0, 1):
                            for az in (-1, 0, 1):
                                b = head[((cx + ax) * 73856093 ^ (cy + ay) * 19349663 ^ (cz + az) * 83492791) % T]
                                while b >= 0:
                                    ii, jj = b // M, b % M
                                    if ii > i:
                                        dx = x[i, j, 0] - x[ii, jj, 0]; dy = x[i, j, 1] - x[ii, jj, 1]; dz = x[i, j, 2] - x[ii, jj, 2]; d2 = dx * dx + dy * dy + dz * dz
                                        if d2 < (2 * r) ** 2 and d2 > 1e-12:
                                            d = np.sqrt(d2); w0 = 0.0 if j < pin else 1.0; w1 = 0.0 if jj < pin else 1.0; w = w0 + w1
                                            if w > 0: c = (2 * r - d) / d / w * .5; x[i, j, 0] += dx * c * w0; x[i, j, 1] += dy * c * w0; x[i, j, 2] += dz * c * w0; x[ii, jj, 0] -= dx * c * w1; x[ii, jj, 1] -= dy * c * w1; x[ii, jj, 2] -= dz * c * w1
                                    b = nxt[b]
            for i in range(N):
                for j in range(pin, M):  # keep the face free: locks slide off to their own side
                    if face[1] < x[i, j, 1] < face[2] and x[i, j, 2] > face[3]:
                        w = face[0] * min(1.0, (face[2] - x[i, j, 1]) / .03)
                        if abs(x[i, j, 0]) < w: s_ = 1.0 if (comb[i, 0] >= 0) else -1.0; x[i, j, 0] += (s_ * w - x[i, j, 0]) * .25
                for j in range(pin, M):
                    d = drape._field(D, o, h, x[i, j], g); nx, ny, nz = g[0], g[1], g[2]; low = r + (gap if x[i, j, 1] < gy else .001)
                    if d < low:
                        c = low - d; x[i, j, 0] += nx * c; x[i, j, 1] += ny * c; x[i, j, 2] += nz * c
                        for k in range(3): x[i, j, k] += (x0[i, j, k] - x[i, j, k]) * .35  # grip on skin and cloth
        for i in range(N):
            for j in range(pin, M):
                for k in range(3): v[i, j, k] = (x[i, j, k] - x0[i, j, k]) / dt
    return x


def hang(g, start, way, length, r=.0045, nodes=22, comb=None, gap=.013, steps=420, stiff=.35, seed=0, ahead=None, wall=(.070, -.150, .040, .035)):
    """Let ropes fall from the points `start` in the directions `way`. `comb`: a push per rope while they settle. `ahead`: which ones are laid over the shoulder to the front. `wall`: half width, bottom and top (from the middle of the head) and depth of the space kept free before the face. Returns points (n, nodes, 3)."""
    start, way = np.asarray(start, float), np.asarray(way, float); n = len(start); length = np.broadcast_to(np.asarray(length, float), n); rest = length / (nodes - 1); way = way / np.linalg.norm(way, axis=1, keepdims=True); rng = np.random.default_rng(seed)
    x = start[:, None] + way[:, None] * (rest[:, None] * np.arange(nodes))[..., None] + rng.normal(size=(n, nodes, 3)) * .0006 * (np.arange(nodes) > 1)[None, :, None]
    # laid out in the air first, bending outwards and down, so nothing starts inside the body
    s = (rest[:, None] * np.arange(nodes)); c = scalp.CENTRE[g]; out = start - c; out[:, 1] = 0; out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-6; f = smooth(.0, .09, s)[..., None]; x = x * (1 - f) + (start[:, None] + way[:, None] * .03 + out[:, None] * np.minimum(s, .085)[..., None] * 1.0 - np.array([0, 1.0, 0]) * np.maximum(0, s - .06)[..., None]) * f
    if ahead is not None:
        J = body.pose(g).J; sh = J[BI['shoulder.L']]
        for i in np.where(ahead)[0]:
            sx = 1.0 if start[i, 0] >= 0 else -1.0; far = .072 + .030 * rng.random(); q = np.array([start[i], start[i] + way[i] * .02, [sx * .080, start[i, 1] - .035, c[2] - .035], [sx * far * 1.02, sh[1] + .085, sh[2] + .02], [sx * far, sh[1] + .05, sh[2] + .11], [sx * far, sh[1] - .10, sh[2] + .19], [sx * far, sh[1] - 1.0, sh[2] + .19]]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; x[i] = np.stack([np.interp(rest[i] * np.arange(nodes), L, q[:, k]) for k in range(3)], 1)
    sdf, _ = body.collider(g); comb = np.zeros((n, 3)) if comb is None else np.asarray(comb, float); hp = body.pose(g).J[BI['neck'], 1] + .05
    return _hang(x, np.zeros_like(x), rest, 2, sdf.d.astype(np.float64), sdf.o.astype(float), sdf.h, gap, hp, r, steps, 1 / 90, comb, stiff, np.array([wall[0], c[1] + wall[1], c[1] + wall[2], c[2] + wall[3]]))


# ------------------------------------------------------------------ building
class Hair:
    """Geometry in the making. Per vertex: place, normal, picture position, how far along the lock (0 root, 1 tip), picture number, how much it swings."""
    def __init__(s, g): s.g = g; s.x, s.n, s.uv, s.tip, s.tile, s.swing, s.t, s.k, s.second = [], [], [], [], [], [], [], 0, []

    def add(s, x, n, uv, tip, tile, tri, swing=0.0, second=0.0):
        m = len(x); s.x.append(np.asarray(x, float)); s.n.append(np.asarray(n, float)); s.uv.append(np.asarray(uv, float)); s.tip.append(np.broadcast_to(np.asarray(tip, float), m)); s.tile.append(np.full(m, TILES.index(tile))); s.swing.append(np.broadcast_to(np.asarray(swing, float), m)); s.second.append(np.broadcast_to(np.asarray(second, float), m)); s.t.append(np.asarray(tri) + s.k); s.k += m; return s

    def done(s, cover=True):
        x, n, uv, tip, tile, sw, sec, t = (np.concatenate(q) for q in (s.x, s.n, s.uv, s.tip, s.tile, s.swing, s.second, s.t)); n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
        p = faces.head(s.g)[:BODY]; sh = ao(x, n, t, [(p, body.TRI)] if cover else [], rays=40, size=260); return dict(x=x, n=n, uv=uv, tip=tip, tile=tile, swing=sw, second=sec, tri=t, shade=.35 + .65 * smooth(.02, .75, sh))


def tube(H, P, r, tile, pitch, sides=5, half=None, wrap=.60, swing=None, tip0=0.0, twist=0.0, end=.35, second=0.0, squash=1.0):
    """Round ropes along the lines P (n, m, 3). `r`: radius, one or per line and node; `pitch`: metres per repeat of the picture; `half`: outward normals (n, m, 3) for plaits lying on the scalp, of which only the outside is made."""
    P = np.asarray(P, float); n, m = P.shape[:2]; r = np.broadcast_to(np.asarray(r, float), (n, m)) if np.ndim(r) != 1 else np.broadcast_to(np.asarray(r, float)[:, None], (n, m)); T = np.gradient(P, axis=1); T /= np.linalg.norm(T, axis=2, keepdims=True) + 1e-9
    if half is None:
        c = scalp.CENTRE[H.g]; O = P - np.array([c[0], 0, c[2]]); O[..., 1] = 0; O += [0, .02, 0]
    else: O = half
    O = O - T * (O * T).sum(2, keepdims=True); O /= np.linalg.norm(O, axis=2, keepdims=True) + 1e-9; W = np.cross(T, O); k = sides + 1; a = (np.linspace(-np.pi, np.pi, k) if half is None else np.linspace(-np.pi * wrap, np.pi * wrap, k)); s = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), axis=1)], 1); f = s / s[:, -1:]
    rr = r * np.where(f > .97, end, 1.0); ca, sa = np.cos(a), np.sin(a); N_ = ca[None, None, :, None] * O[:, :, None] + sa[None, None, :, None] * W[:, :, None]; X = P[:, :, None] + N_ * rr[:, :, None, None] * (1.0 if squash == 1 else np.stack([np.ones(k), np.ones(k), np.ones(k)], 1)[None, None]); U = np.stack([np.broadcast_to(np.linspace(0, 1, k), (n, m, k)) + twist, np.broadcast_to((s / pitch)[..., None], (n, m, k))], -1)
    q = np.arange(m * k).reshape(m, k); t1 = np.concatenate([np.stack([q[:-1, :-1], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:]], -1).reshape(-1, 3)]); T_ = (t1[None] + (np.arange(n) * m * k)[:, None, None]).reshape(-1, 3)
    sw = 0.0 if swing is None else np.broadcast_to(np.asarray(swing)[..., None], (n, m, k)).ravel(); se = np.broadcast_to(np.asarray(second, float) if np.ndim(second) == 0 else np.broadcast_to(np.asarray(second, float)[..., None], (n, m, k)), (n, m, k)).ravel(); H.add(X.reshape(-1, 3), N_.reshape(-1, 3), U.reshape(-1, 2), np.broadcast_to(f[..., None], (n, m, k)).ravel(), tile, T_, sw, se); return H


def cards(H, P, width, tile, swing=None, bow=.22, round_=.55, taper=.75, lift=0.0, flip=1.0, second=0.0, reps=1.0, face=None):
    """Flat locks along the lines P, facing away from the head, a little bowed; their light is that of a round head of hair."""
    P = np.asarray(P, float); n, m = P.shape[:2]; T = np.gradient(P, axis=1); T /= np.linalg.norm(T, axis=2, keepdims=True) + 1e-9; c = scalp.CENTRE[H.g]; A = np.broadcast_to(c, P.shape).copy(); A[..., 1] = np.minimum(P[..., 1], c[1]); O = P - A; O -= T * (O * T).sum(2, keepdims=True); O /= np.linalg.norm(O, axis=2, keepdims=True) + 1e-9
    light = O
    if face is not None: light = (P - c) / np.linalg.norm(P - c, axis=2, keepdims=True); O = np.broadcast_to(face, P.shape); O = O - T * (O * T).sum(2, keepdims=True); O /= np.linalg.norm(O, axis=2, keepdims=True) + 1e-9  # locks standing up from the head face where they are told, and are lit like the round head of hair they are part of
    W = np.cross(T, O); s = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), axis=1)], 1); f = s / s[:, -1:]; w = np.broadcast_to(np.asarray(width, float).reshape(-1, 1) if np.ndim(width) == 1 else width, (n, m)) * (1 - (1 - taper) * smooth(.6, 1, f)); a = np.array([-1, 0, 1.0]); X = P[:, :, None] + W[:, :, None] * (w[..., None] * a / 2)[..., None] - O[:, :, None] * (bow * w[..., None] * np.abs(a) / 2)[..., None] + O[:, :, None] * lift; N_ = light[:, :, None] * 1.0 + W[:, :, None] * (a * round_)[None, None, :, None]; k = 3
    U = np.stack([np.broadcast_to((a + 1) / 2, (n, m, k)), np.broadcast_to(f[..., None], (n, m, k)) * (reps - .035)], -1); q = np.arange(m * k).reshape(m, k); t1 = np.concatenate([np.stack([q[:-1, :-1], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:]], -1).reshape(-1, 3)]); T_ = (t1[None] + (np.arange(n) * m * k)[:, None, None]).reshape(-1, 3)
    sw = 0.0 if swing is None else np.broadcast_to(np.asarray(swing)[..., None], (n, m, k)).ravel(); H.add(X.reshape(-1, 3), N_.reshape(-1, 3), U.reshape(-1, 2), np.broadcast_to(f[..., None], (n, m, k)).ravel(), tile, T_, sw, second); return H


@lru_cache(None)
def _cap(g, res):
    """A regular grid of triangles over the hairy part of the head: chart positions, points, normals, triangles, metres inside the hairline."""
    k = np.linspace(-.98, .98, res); c = np.stack(np.meshgrid(k, k), -1); p, n = on(g, c); ok = np.isfinite(p[..., 0]); d = np.where(ok, scalp.inside(g, np.nan_to_num(p)), -1); q = np.arange(res * res).reshape(res, res); quad = np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 4); keep = (ok.ravel()[quad].all(1)) & (d.ravel()[quad] > -.006).any(1); t = mh.tris(quad[keep]); u = np.unique(t); r = np.zeros(res * res, int); r[u] = np.arange(len(u)); p, n = p.reshape(-1, 3)[u], n.reshape(-1, 3)[u]; t = r[t]; f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); t = np.where(((f * n[t].mean(1)).sum(1) < 0)[:, None], t[:, ::-1], t); return c.reshape(-1, 2)[u], p, n, t, d.ravel()[u]


def shells(H, thick, layers=5, res=26, tile='coil', scale=.075, shape=None, base=.0008, edge=.012):
    """Stacked see-through skins over the scalp: afros and short cuts with a fuzzy outline. `thick(c, p, d)`: hair length at chart position c, point p, d metres inside the hairline."""
    g = H.g; c, p, n, t, d = _cap(g, res); L = thick(c, p, np.maximum(d, 0)) * smooth(-.002, edge, d); uv = c * scalp.WIDE * .095 / scale
    for i in range(layers): f = (i + .25) / layers; x = p + n * (base + L * f)[:, None]; x = shape(x, f, c) if shape else x; keep = (L[t] > .0003).any(1); H.add(x, mh.normals(x, t), uv, np.maximum(np.maximum(f * .80, 1.05 - 1.05 * smooth(-.001, edge * .75, d)), 1.05 - 1.05 * smooth(.0003, .0022, L)), tile, t[keep], 0.0)
    return H


def ball(H, at, size, tile='coil', layers=4, res=14, scale=.075, rough=.06, seed=0, swing=0.0, solid=False, squash=None, turn=None):
    """A puff or bun: an ellipsoid of hair with a fuzzy outline (`solid`: gelled or wrapped hair)."""
    at, size = np.asarray(at, float), np.broadcast_to(np.asarray(size, float), 3); a = np.linspace(0, 2 * np.pi, res * 2 + 1); b = np.linspace(0, np.pi, res + 1); A, B = np.meshgrid(a, b); d = np.stack([np.sin(B) * np.cos(A), np.cos(B), np.sin(B) * np.sin(A)], -1); d = d if turn is None else d @ np.asarray(turn).T; q = np.arange((res + 1) * (2 * res + 1)).reshape(res + 1, -1); t = np.concatenate([np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 3)]); D = d.reshape(-1, 3); w = 1 + rough * noise(D * .05 + seed, 60, seed); uv = np.stack([A * size[0] / scale, B * size[1] / scale], -1).reshape(-1, 2)
    if solid: uv = np.stack([A / (2 * np.pi) * 3, B / np.pi * 1.0], -1).reshape(-1, 2)
    for i in range(1 if solid else layers): f = 0 if solid else (i + .25) / layers; x = at + D * size * (w * (1.0 if solid else .72 + .30 * f))[:, None]; H.add(x, D / size, uv, f * .80, tile, t, swing)
    return H


def rows(g, starts, ends, bend=0.0, m=26, lift=.002, keep=True):
    """Lines on the scalp from chart positions `starts` to `ends`, bowed sideways by `bend`. Returns chart lines, points and normals."""
    s, e = np.asarray(starts, float), np.asarray(ends, float); f = np.linspace(0, 1, m)[None, :, None]; c = s[:, None] * (1 - f) + e[:, None] * f; d = e - s; side = np.stack([-d[:, 1], d[:, 0]], 1); c = c + side[:, None] * (np.broadcast_to(np.asarray(bend, float), len(s))[:, None, None] * np.sin(np.pi * f)); p, n = on(g, c, lift); return c, p, n


def across(g, lines):
    """For every pixel of the scalp chart: 0 on a row, 1 halfway to the next one."""
    s = scalp.scalp(g); q = s.q; ds = []
    for L in lines: ds.append(cKDTree(L).query(q)[0])
    d = np.sort(np.stack(ds, 1), 1)[:, :2]; return 2 * d[:, 0] / (d[:, 0] + d[:, 1] + 1e-9) * (1 - .7 * smooth(.017, .022, d[:, 0]))  # what lies outside every row is combed hair, not a parting


def dense(L, k=6):
    """A line with k times as many points."""
    i = np.arange(len(L)); j = np.linspace(0, len(L) - 1, (len(L) - 1) * k + 1); return np.stack([np.interp(j, i, L[:, a]) for a in range(3)], 1)
