"""Flat pattern pieces, in metres. Every piece is a loop of named edges running anticlockwise as seen from outside the garment, so two edges sewn together always run opposite ways."""
import numpy as np
from scipy.spatial import Delaunay, cKDTree
import shapely
import mh


def bezier(*p, n=40):
    p = np.array(p, float); t = np.linspace(0, 1, n)[:, None]; q = [p[i][None] * np.ones_like(t) for i in range(len(p))]
    while len(q) > 1: q = [a + (b - a) * t for a, b in zip(q, q[1:])]
    return q[0]


def line(*p): return np.array(p, float)
def length(c): return np.linalg.norm(np.diff(c, axis=0), axis=1).sum()


def through(*pts, n=60, tension=.5):
    """A smooth curve through points (Catmull-Rom, centripetal)."""
    from scipy.interpolate import PchipInterpolator, CubicSpline
    p = np.array(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .5)]; u = np.linspace(0, s[-1], n)
    return np.stack([PchipInterpolator(s, p[:, k])(u) if tension > .9 else CubicSpline(s, p[:, k], bc_type='natural')(u) for k in (0, 1)], 1)


def resample(c, n):
    c = np.asarray(c, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; u = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(u, s, c[:, k]) for k in range(2)], 1)


def mirror(edges):
    """The other side: x changes sign, edges and their points run the other way round, L and R swap names."""
    swap = lambda n: n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]] if n[-1] in 'LR' else n
    return [(swap(n), (np.asarray(c) * [-1, 1])[::-1]) for n, c in reversed(edges)]


class Piece:
    def __init__(s, name, edges, place, part, **k): s.name, s.edges, s.place, s.part, s.k = name, edges, place, part, k


class Cut:
    """All pieces meshed: `uv` pattern metres, `piece` number, `edge[(piece, edge)]` vertex numbers in order, triangles, sewn pairs."""
    def __init__(c, pieces, seams, h=.01):
        n = {}
        L = {(p.name, e): length(np.asarray(q)) for p in pieces for e, q in p.edges}
        for a, b in seams: n[a] = n[b] = max(2, int(round(max(L[a], L[b]) / h)))
        uv, piece, tri, c.edge, c.names, off = [], [], [], {}, [p.name for p in pieces], 0; c.pieces = pieces
        for k, p in enumerate(pieces):
            ring = []
            for e, q in p.edges:
                m = n.get((p.name, e), max(2, int(round(L[p.name, e] / h)))); r = resample(q, m); at = off + len(ring); ring += list(r[:-1]); c.edge[p.name, e] = (at, m)
            ring = np.array(ring); poly = shapely.Polygon(ring); assert poly.is_valid, (p.name, shapely.is_valid_reason(poly)); lo, hi = ring.min(0), ring.max(0)
            gx, gy = np.meshgrid(np.arange(lo[0] + h * .5, hi[0], h), np.arange(lo[1] + h * .5, hi[1], h * .97)); g = np.c_[gx.ravel(), gy.ravel()]
            g = g[shapely.contains_xy(poly, g[:, 0], g[:, 1])]; g = g[cKDTree(resample(np.r_[ring, ring[:1]], len(ring) * 3)).query(g)[0] > .62 * h]
            q = np.r_[ring, g]; t = Delaunay(q).simplices; m = q[t].mean(1); inside = shapely.contains_xy(poly, m[:, 0], m[:, 1])
            a = q[t]; u, w = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]; ar = u[:, 0] * w[:, 1] - u[:, 1] * w[:, 0]; inside &= np.abs(ar) > .02 * h * h; t = t[inside]; ar = ar[inside]; t[ar < 0] = t[ar < 0][:, ::-1]
            for e, _ in p.edges:
                at, m = c.edge[p.name, e]; c.edge[p.name, e] = off + (at - off + np.arange(m + 1)) % len(ring)
            uv.append(q); piece.append(np.full(len(q), k)); tri.append(t + off); off += len(q)
        c.uv, c.piece, c.tri = np.concatenate(uv), np.concatenate(piece), np.concatenate(tri)
        c.x = np.concatenate([p.place(c.uv[c.piece == k]) for k, p in enumerate(pieces)])
        none = [np.zeros(0, int)]; c.si, c.sj = np.concatenate(none + [c.edge[a] for a, _ in seams]), np.concatenate(none + [c.edge[b][::-1] for _, b in seams])
        c.weld = c._weld()

    def _weld(c):
        import scipy.sparse as sp
        from scipy.sparse.csgraph import connected_components
        n = len(c.uv); return connected_components(sp.coo_matrix((np.ones(len(c.si)), (c.si, c.sj)), shape=(n, n)), False)[1]

    def pick(c, piece, fn=None):
        s = c.piece == c.names.index(piece); return s if fn is None else s & fn(c.uv[:, 0], c.uv[:, 1])


def locate(uv, tri, piece, q, qpiece, k=16):
    """For pattern points q: the triangle of a mesh they lie in and their weights there (clamped to the nearest one at the rims)."""
    out_t, out_b = np.zeros(len(q), int), np.zeros((len(q), 3)); tp = piece[tri[:, 0]]
    for m in np.unique(qpiece):
        T = np.where(tp == m)[0]; Q = np.where(qpiece == m)[0]; a = uv[tri[T]]; near = cKDTree(a.mean(1)).query(q[Q], k=min(k, len(T)))[1].reshape(len(Q), -1); A = a[near]; e1, e2 = A[:, :, 1] - A[:, :, 0], A[:, :, 2] - A[:, :, 0]; d = q[Q][:, None] - A[:, :, 0]
        det = e1[..., 0] * e2[..., 1] - e1[..., 1] * e2[..., 0]; flat = np.abs(det) < 1e-12; det = np.where(flat, 1.0, det); v = (d[..., 0] * e2[..., 1] - d[..., 1] * e2[..., 0]) / det; w = (e1[..., 0] * d[..., 1] - e1[..., 1] * d[..., 0]) / det; b = np.stack([1 - v - w, v, w], -1); bad = np.maximum(0, -b.min(-1)) + flat * 1e6; i = bad.argmin(1); r = np.arange(len(Q))
        B = np.clip(b[r, i], 0, None); out_t[Q] = T[near[r, i]]; out_b[Q] = B / B.sum(1, keepdims=True)
    return out_t, out_b


def threads(c, shear=.3, bend=.02, grain=1.0, scale=None):
    """Length constraints: along the weave stiff, across it soft, and a weak one over every fold line. `scale`: per vertex (across, along) shrink factors."""
    e = mh.edges(c.tri); d = c.uv[e[:, 1]] - c.uv[e[:, 0]]; L = np.linalg.norm(d, axis=1); a = np.arctan2(d[:, 1], d[:, 0]); k = shear + (grain - shear) * np.cos(2 * a) ** 2
    if scale is not None: m = .5 * (scale[e[:, 0]] + scale[e[:, 1]]); L = np.hypot(d[:, 0] * m[:, 0], d[:, 1] * m[:, 1])
    t = c.tri; h = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); o = np.concatenate([t[:, 2], t[:, 0], t[:, 1]]); key = h[:, 0].astype(np.int64) * len(c.uv) + h[:, 1]; s = np.argsort(key, kind='stable'); key, o = key[s], o[s]
    m = np.where(key[1:] == key[:-1])[0]; b = np.stack([o[m], o[m + 1]], 1); db = c.uv[b[:, 1]] - c.uv[b[:, 0]]
    if scale is not None: db = db * (.5 * (scale[b[:, 0]] + scale[b[:, 1]]))
    ei = np.r_[e[:, 0], b[:, 0]]; ej = np.r_[e[:, 1], b[:, 1]]; rest = np.r_[L, np.linalg.norm(db, axis=1)]; stiff = np.r_[k, np.full(len(b), bend)]
    p = np.random.default_rng(1).permutation(len(ei)); return ei[p], ej[p], rest[p], stiff[p]
