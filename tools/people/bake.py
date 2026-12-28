"""From a draped high mesh to game meshes: three levels of detail and one small texture with folds, seams and shade.

Texture channels: tangent-space normal x and y, shade (half = plain), and how much of the garment's second colour (stitching, buttons, trims)."""
import ctypes, math
import numpy as np
import scipy.ndimage as nd
from scipy.signal import fftconvolve
from scipy.spatial import cKDTree
import shapely
import meshoptimizer as mo
from meshoptimizer._loader import lib
import mh
from quick import _raster, _frame
from pattern import locate, resample

_simplify = lib.meshopt_simplifyWithAttributes  # the Python wrapper leaves out the argument types
_V, _Z = ctypes.c_void_p, ctypes.c_size_t; _simplify.argtypes = [_V, _V, _Z, _V, _Z, _Z, _V, _Z, _V, _Z, _V, _Z, ctypes.c_float, ctypes.c_uint, _V]; _simplify.restype = _Z
GAP = 3  # empty pixels kept round every chart


class Shell:
    """One garment while it is being made: vertices with pattern coordinates (metres), pieces, and welded groups for smooth shading."""
    def __init__(s, c=None):
        s.names, s.rings = [], []
        if c is None: s.uv, s.x, s.tri, s.piece, s.weld, s.edge = np.zeros((0, 2)), np.zeros((0, 3)), np.zeros((0, 3), int), np.zeros(0, int), np.zeros(0, int), {}; return
        s.uv, s.x, s.tri, s.piece, s.weld, s.edge, s.names = c.uv.copy(), c.x.copy(), c.tri.copy(), c.piece.copy(), c.weld.copy(), dict(c.edge), list(c.names)
        s.rings = [np.concatenate([np.asarray(q)[:-1] for _, q in p.edges]) for p in c.pieces]

    def grid(s, name, X, U, V, closed=False, flip=False):
        """Add a strip or tube given as a grid of points X[i, j] with pattern coordinates U[i, j], V[i, j]."""
        a, b = X.shape[:2]; n = len(s.uv); q = np.arange(a * b).reshape(a, b) + n; t = np.concatenate([np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 3)]); t = t[:, ::-1] if flip else t
        w = q - n + (s.weld.max() + 1 if n else 0)
        if closed: w[-1] = w[0]
        s.names.append(name); k = len(s.names) - 1; s.uv = np.r_[s.uv, np.stack([U, V], -1).reshape(-1, 2)]; s.x = np.r_[s.x, X.reshape(-1, 3)]; s.tri = np.r_[s.tri, t]; s.piece = np.r_[s.piece, np.full(a * b, k)]; s.weld = np.r_[s.weld, w.ravel()]
        s.edge[name, 'low'], s.edge[name, 'high'] = q[:, 0], q[:, -1]; s.rings.append(np.concatenate([np.stack([U, V], -1)[:, 0], np.stack([U, V], -1)[-1, 1:], np.stack([U, V], -1)[::-1, -1][1:], np.stack([U, V], -1)[0, ::-1][1:-1]])); return k

    def cut(s, keep):
        """Drop triangles that have a point outside `keep` (a rule on vertices), for example the part of a shirt inside the trousers."""
        s.tri = s.tri[keep[s.tri].all(1)]; return s

    def normals(s):
        f = np.unique(s.weld, return_index=True)[1]; m = np.zeros(s.weld.max() + 1, int); m[s.weld[f]] = np.arange(len(f)); return mh.normals(s.x[f], m[s.weld][s.tri])[m[s.weld]]


# ------------------------------------------------------------------ simplification
def simplify(tri, x, attr, weight, target, error=.05, border=False):
    """meshoptimizer's edge collapse, keeping seams between charts."""
    idx = np.ascontiguousarray(tri.astype(np.uint32).ravel()); out = np.zeros(len(idx), np.uint32); p = np.ascontiguousarray(x.astype(np.float32)); a = np.ascontiguousarray(attr.astype(np.float32)); w = np.ascontiguousarray(np.asarray(weight, np.float32)); ptr = lambda v: v.ctypes.data_as(ctypes.c_void_p)
    n = _simplify(ptr(out), ptr(idx), len(idx), ptr(p), len(p), 12, ptr(a), a.shape[1] * 4, ptr(w), a.shape[1], None, int(target) * 3, error, int(border), None); return out[:n].reshape(-1, 3).astype(int)


def compact(tri):
    """Triangles in cache-friendly order and the vertices they use, in order of use."""
    used, t = np.unique(tri, return_inverse=True); t = np.ascontiguousarray(t.reshape(-1).astype(np.uint32)); o = np.zeros_like(t); mo.optimize_vertex_cache(o, t, len(t), len(used)); r = np.zeros(len(used), np.uint32); mo.optimize_vertex_fetch_remap(r, o, len(o), len(used)); order = np.argsort(r); return used[order], r[o].reshape(-1, 3).astype(int)


# ------------------------------------------------------------------ atlas
def pack(rings, N, fine=None):
    """Place the pieces in a square of N pixels at the largest common scale. Returns pixels per metre and per piece a 2x3 matrix from pattern metres to pixels. `fine`: extra scale per piece."""
    fine = fine or [1.0] * len(rings); K = max(1, N // 160); M = N // K; order = np.argsort([-shapely.Polygon(r).area * f * f for r, f in zip(rings, fine)])
    def attempt(s):
        occ = np.zeros((M, M)); out = [None] * len(rings)
        for i in order:
            best = None
            for rot in (0, 1):
                r = rings[i] * s * fine[i]; r = r @ np.array([[0, 1], [-1, 0]]) if rot else r; lo = r.min(0); q = (r - lo) / K; w, h = np.ceil(q.max(0) + 2 * GAP / K + 1).astype(int)
                if w > M or h > M: continue
                gx, gy = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); poly = shapely.Polygon(q + GAP / K).buffer(GAP / K + .75); m = shapely.contains_xy(poly, gx.ravel(), gy.ravel()).reshape(h, w).astype(float)
                free = np.round(fftconvolve(occ, m[::-1, ::-1], 'valid')) < .5
                if not free.any(): continue
                yy, xx = np.where(free); k = np.argmin(np.maximum(yy + h, xx + w) * 1000 + yy + xx); c = (max(yy[k] + h, xx[k] + w), yy[k] + xx[k])
                if best is None or c < best[0]: best = (c, rot, yy[k], xx[k], m, lo)
            if best is None: return None
            _, rot, y, x, m, lo = best; occ[y:y + m.shape[0], x:x + m.shape[1]] += m; R = (np.array([[0, -1], [1, 0]]) if rot else np.eye(2)) * s * fine[i]; out[i] = np.c_[R, np.array([x, y]) * K + GAP - lo]
        return out
    area = sum(shapely.Polygon(r).area * f * f for r, f in zip(rings, fine)); lo, hi, got = 0.0, N / math.sqrt(area), None
    for _ in range(11):
        mid = (lo + hi) / 2; a = attempt(mid)
        if a: lo, got = mid, a
        else: hi = mid
    return lo, got


def ao(x, n, tri, extra=(), rays=56, size=300):
    """How open to the sky and surroundings each vertex is (0 to 1), from depth pictures taken from all round."""
    P, T, k = [x], [tri], len(x)
    for p, t in extra: P.append(p); T.append(t + k); k += len(p)
    P = np.concatenate(P); T = np.concatenate(T); c = P.mean(0); R = np.linalg.norm(P - c, axis=1).max() * 1.02; i = np.arange(rays) + .5; ph = np.arccos(1 - 2 * i / rays); th = np.pi * (1 + 5 ** .5) * i; D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1); got = np.zeros(len(x)); tot = np.zeros(len(x))
    for d in D:
        F = _frame(d * 5, (0, 0, 0)) if abs(d[1]) < .99 else np.array([[1, 0, 0], [0, 0, 1], [0, -np.sign(d[1]), 0]], float); q = (P - c) @ F.T; px = np.stack([(q[:, 0] / R * .5 + .5) * size, (q[:, 1] / R * .5 + .5) * size, q[:, 2] + R + .1], 1); z = np.full((size, size), 1e9); _raster(px, T, z, np.full((size, size), -1), np.zeros((size, size, 3)), size, size)
        u = px[:len(x)]; ix, iy = np.clip(u[:, 0].astype(int), 0, size - 1), np.clip(u[:, 1].astype(int), 0, size - 1); w = np.clip(n @ d, 0, 1) * (1.15 if d[1] > 0 else .85); got += w * (u[:, 2] < z[iy, ix] + .012); tot += w
    return got / np.maximum(tot, 1e-6)


class Canvas:
    """The garment's texture while details are drawn on it, in metres on the flat pattern."""
    def __init__(s, shell, N=512, fine=None, cover=()):
        s.g, s.N = shell, N; s.scale, s.M = pack(shell.rings, N, fine); s.fine = fine or [1.0] * len(shell.rings); s.id = np.full((N, N), -1); s.p = np.zeros((N, N, 2)); yy, xx = np.mgrid[0:N, 0:N]; best = np.full((N, N), 1e9)
        for k, (r, A) in enumerate(zip(shell.rings, s.M)):
            inv = np.linalg.inv(A[:, :2]); q = np.stack([xx + .5 - A[0, 2], yy + .5 - A[1, 2]], -1) @ inv.T; poly = shapely.Polygon(r).buffer(0); lo, hi = r.min(0) - .02, r.max(0) + .02; m = ((q >= lo) & (q <= hi)).all(-1); d = np.full((N, N), 1e9); pts = shapely.points(q[m]); d[m] = shapely.distance(poly, pts) * s.scale * s.fine[k]
            take = (d < GAP) & (d < best); best[take] = d[take]; s.id[take] = k; s.p[take] = q[take]
        s.on = s.id >= 0; s.h = np.zeros((N, N)); s.shade = np.ones((N, N)); s.b = np.zeros((N, N)); s.cover = cover

    def at(s, piece): return s.on & (s.id == s.g.names.index(piece))

    def near(s, piece, edge, reach=.12):
        """For the pixels of a piece: distance to one of its edges and the position along it, in metres (far away elsewhere)."""
        m = s.at(piece); q = edge if not isinstance(edge, str) else s.g.uv[s.g.edge[piece, edge]]; q = resample(q, max(2, int(mh_len(q) / .0008))); d = np.full((s.N, s.N), 9.0); a = np.zeros((s.N, s.N)); dd, i = cKDTree(q).query(s.p[m], distance_upper_bound=reach); ok = np.isfinite(dd); idx = np.where(m); d[idx[0][ok], idx[1][ok]] = dd[ok]; a[idx[0][ok], idx[1][ok]] = i[ok] * .0008; return d, a

    # heights in metres
    def groove(s, d, at=0.0, width=.0016, depth=.0006, shade=.86): g = np.exp(-((d - at) / width) ** 2); s.h -= g * depth; s.shade *= 1 - g * (1 - shade); return s
    def stitch(s, d, a, at, pitch=.007, width=.0011, height=.0004, b=.7):
        """A line of thread at a distance from an edge, in the second colour."""
        g = np.exp(-((d - at) / width) ** 2); dash = np.clip(1.6 * np.sin(a / pitch * 2 * np.pi) + .9, 0, 1); s.h += g * (height * dash - .0004); s.b = np.maximum(s.b, g * dash * b); s.shade *= 1 - .10 * g; return s
    def band(s, d, width, height=.0007, soft=.0012, shade=1.0): k = 1 / (1 + np.exp(np.clip((d - width) / soft, -50, 50))); k[d > 5] = 0; s.h += k * height; s.shade *= 1 - k * (1 - shade); return s
    def rib(s, d, a, width, pitch=.0055, height=.0005): k = 1 / (1 + np.exp(np.clip((d - width) / .001, -50, 50))); k[d > 5] = 0; w = .5 + .5 * np.sin(a / pitch * 2 * np.pi); s.h += k * (w * height + .0008); s.shade *= 1 - k * (1 - w) * .16; return s.groove(d, width, .0014, .0007, .8)
    def colour(s, m, amount=1.0): s.b = np.maximum(s.b, np.clip(m, 0, 1) * amount); return s
    def shape(s, piece, poly, height=.0012, soft=.0010, stitch=.0045, shade=.97, b=.0, pitch=.007, open_top=None):
        """A flat piece sewn on top (pocket, patch): raised, with a stitched border. `poly`: pattern points; `open_top`: index of the edge left unsewn."""
        poly = np.asarray(poly, float); m = s.at(piece); d = np.full((s.N, s.N), -9.0); P = shapely.Polygon(poly); q = shapely.points(s.p[m]); inside = shapely.contains(P, q); e = shapely.distance(P.exterior, q); d[m] = np.where(inside, e, -e); k = 1 / (1 + np.exp(np.clip(-d / soft, -50, 50))); s.h += k * height; s.shade *= 1 - k * (1 - shade); s.groove(d, -.001, .0016, .0004, .78)
        if b: s.colour(k, b)
        if stitch:
            for i in range(len(poly)):
                if i == open_top: continue
                x, a = s.near(piece, np.array([poly[i], poly[(i + 1) % len(poly)]])); x = np.where(d > 0, x, 9.); s.stitch(x, a, stitch, pitch)
        return s
    def button(s, piece, at, r=.0055, b=1.0):
        d = np.where(s.at(piece), np.hypot(s.p[..., 0] - at[0], s.p[..., 1] - at[1]), 9.0); k = 1 / (1 + np.exp(np.clip((d - r) / .0006, -50, 50))); s.h += k * .0016 - np.exp(-((d - r * .55) / .001) ** 2) * .0006; s.shade *= 1 - .3 * np.exp(-((d - r * 1.15) / .0012) ** 2); return s.colour(k, b)

    def finish(s, low, smooth_shade=1.0, strength=1.0, noise=0.0):
        """`low`: triangles of the nearest game mesh. Writes the folds that mesh cannot show into the normals."""
        g, N = s.g, s.N; n = g.normals(); w = np.unique(g.weld, return_index=True)[1]; m = np.zeros(g.weld.max() + 1, int); m[g.weld[w]] = np.arange(len(w)); open_ = ao(g.x[w], n[w], m[g.weld][g.tri], s.cover)[m[g.weld]]
        yy, xx = np.where(s.on); q, qp = s.p[yy, xx], s.id[yy, xx]; t, b = locate(g.uv, g.tri, g.piece, q, qp); hi = np.einsum('nk,nkj->nj', b, n[g.tri[t]]); hi /= np.linalg.norm(hi, axis=1, keepdims=True); sh = (b * open_[g.tri[t]]).sum(1); used = np.zeros(len(g.x), bool); used[g.tri] = True
        t, b = locate(g.uv, low, g.piece, q, qp); T = low[t]; nn = np.einsum('nk,nkj->nj', b, n[T]); nn /= np.linalg.norm(nn, axis=1, keepdims=True); uv = s.atlas(); e1, e2 = g.x[T[:, 1]] - g.x[T[:, 0]], g.x[T[:, 2]] - g.x[T[:, 0]]; d1, d2 = uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]
        # the same frame the game's shader builds from screen derivatives: gradients of u and v along the surface
        c1, c2 = np.cross(e2, nn), np.cross(nn, e1); G = [c1 * d1[:, [k]] + c2 * d2[:, [k]] for k in (0, 1)]; sg = np.sign((nn * np.cross(e1, e2)).sum(1, keepdims=True)); sg[sg == 0] = 1; L = np.maximum(np.linalg.norm(G[0], axis=1), np.linalg.norm(G[1], axis=1))[:, None] + 1e-12; Tn, Bn = G[0] * sg / L, G[1] * sg / L
        A = np.stack([Tn, Bn, nn], -1); det = np.linalg.det(A); A[np.abs(det) < 1e-4] = np.eye(3); c = np.linalg.solve(A, hi[..., None])[..., 0]; z = np.maximum(c[:, 2], .25); c = c / z[:, None] * strength
        H = nd.gaussian_filter(s.h, .5); gx = np.zeros((N, N)); gy = np.zeros((N, N)); gx[:, 1:-1] = (H[:, 2:] - H[:, :-2]) / 2; gy[1:-1] = (H[2:] - H[:-2]) / 2; pm = s.scale * np.asarray(s.fine)[s.id[yy, xx]]; edge = nd.binary_erosion(s.on, iterations=1)[yy, xx]; c[:, 0] -= gx[yy, xx] * pm * edge * 1.5; c[:, 1] -= gy[yy, xx] * pm * edge * 1.5
        c[:, 2] = 1; c /= np.linalg.norm(c, axis=1, keepdims=True); out = np.zeros((N, N, 4)); out[..., :2] = .5; out[..., 2] = .5; out[yy, xx, 0] = c[:, 0] * .5 + .5; out[yy, xx, 1] = c[:, 1] * .5 + .5; out[yy, xx, 2] = np.clip((.38 + .62 * sh ** 1.0) * s.shade[yy, xx], 0, 1.2) / 1.25; out[yy, xx, 3] = s.b[yy, xx]
        i = nd.distance_transform_edt(~s.on, return_distances=False, return_indices=True); return np.round(np.clip(out[i[0], i[1]], 0, 1) * 255).astype(np.uint8)

    def atlas(s):
        """Texture coordinates (0 to 1, rows downwards) of every vertex."""
        out = np.zeros_like(s.g.uv)
        for k, A in enumerate(s.M): m = s.g.piece == k; out[m] = (s.g.uv[m] @ A[:, :2].T + A[:, 2]) / s.N
        return out


def mh_len(c): return np.linalg.norm(np.diff(np.asarray(c), axis=0), axis=1).sum()
