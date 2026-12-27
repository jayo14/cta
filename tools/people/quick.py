"""Instant pictures: a small software rasteriser with sun, sky, a shadow map and per-pixel normals. For checking shapes while working."""
import math
import numpy as np
from numba import njit
from PIL import Image


@njit(cache=True, fastmath=True)
def _raster(px, tri, z, ident, bary, W, H):
    for k in range(len(tri)):
        a, b, c = tri[k, 0], tri[k, 1], tri[k, 2]
        x0, y0, x1, y1, x2, y2 = px[a, 0], px[a, 1], px[b, 0], px[b, 1], px[c, 0], px[c, 1]
        if px[a, 2] <= .01 or px[b, 2] <= .01 or px[c, 2] <= .01: continue
        d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-9: continue
        for y in range(max(0, int(min(y0, y1, y2))), min(H - 1, int(max(y0, y1, y2)) + 1) + 1):
            for x in range(max(0, int(min(x0, x1, x2))), min(W - 1, int(max(x0, x1, x2)) + 1) + 1):
                v = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d; w = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d
                if v < 0 or w < 0 or v + w > 1: continue
                q = px[a, 2] * (1 - v - w) + px[b, 2] * v + px[c, 2] * w
                if q < z[y, x]: z[y, x] = q; ident[y, x] = k; bary[y, x, 0] = 1 - v - w; bary[y, x, 1] = v; bary[y, x, 2] = w


@njit(cache=True, fastmath=True)
def _raster_cut(px, tri, z, ident, bary, W, H, U, need, pic, alpha):
    """The same for meshes with holes: `pic` numbers the picture in `alpha` of each triangle (-1: none); a point is there when the picture is above `need`."""
    A = alpha.shape[1]
    for k in range(len(tri)):
        a, b, c = tri[k, 0], tri[k, 1], tri[k, 2]
        x0, y0, x1, y1, x2, y2 = px[a, 0], px[a, 1], px[b, 0], px[b, 1], px[c, 0], px[c, 1]
        if px[a, 2] <= .01 or px[b, 2] <= .01 or px[c, 2] <= .01: continue
        d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-9: continue
        for y in range(max(0, int(min(y0, y1, y2))), min(H - 1, int(max(y0, y1, y2)) + 1) + 1):
            for x in range(max(0, int(min(x0, x1, x2))), min(W - 1, int(max(x0, x1, x2)) + 1) + 1):
                v = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d; w = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d
                if v < 0 or w < 0 or v + w > 1: continue
                q = px[a, 2] * (1 - v - w) + px[b, 2] * v + px[c, 2] * w
                if q >= z[y, x]: continue
                if pic[k] >= 0:
                    i = int(np.floor((U[a, 0] * (1 - v - w) + U[b, 0] * v + U[c, 0] * w) * A)) % A; j = int(np.floor((U[a, 1] * (1 - v - w) + U[b, 1] * v + U[c, 1] * w) * A)) % A
                    if alpha[pic[k], j, i] < need[a] * (1 - v - w) + need[b] * v + need[c] * w: continue
                z[y, x] = q; ident[y, x] = k; bary[y, x, 0] = 1 - v - w; bary[y, x, 1] = v; bary[y, x, 2] = w


def _frame(eye, at):
    f = np.asarray(at, float) - eye; f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); return np.stack([r, np.cross(r, f), f])


class Scene:
    def __init__(s): s.P, s.T, s.N, s.C, s.U, s.M, s.n, s.tex, s.cut, s.alpha = [], [], [], [], [], [], 0, [], [], []

    def add(s, pos, tri, col=(.6, .6, .6), nrm=None, uv=None, image=None, normal=None, at=(0, 0, 0), turn=0, gloss=.15, alpha=None, need=.5):
        """`col`: linear colour, one or per vertex. `image`: (h, w, 3) sRGB floats; `normal`: tangent-space normal map. `alpha`: a repeating picture of where the mesh is solid, above `need` (one or per vertex)."""
        from mh import normals
        a = math.radians(turn); R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); pos = np.asarray(pos, float); n = normals(pos, tri) if nrm is None else nrm
        s.P.append(pos @ R.T + np.asarray(at)); s.N.append(n @ R.T); s.T.append(np.asarray(tri) + s.n); s.n += len(pos); s.C.append(np.broadcast_to(np.asarray(col, float), (len(pos), 3))); s.U.append(np.zeros((len(pos), 2)) if uv is None else uv)
        s.tex.append((image, normal, gloss, alpha is not None)); s.M.append(np.full(len(tri), len(s.tex) - 1)); s.cut.append((np.broadcast_to(np.asarray(need, float), len(pos)), np.full(len(tri), len(s.alpha) if alpha is not None else -1))); alpha is None or s.alpha.append(np.asarray(alpha, float)); return s

    def shoot(s, eye, at, fov=24, size=(700, 900), sun=(-.5, .75, .6), sky=(.60, .70, .85), over=2):
        P, T, N, C, U, M = (np.concatenate(q) for q in (s.P, s.T, s.N, s.C, s.U, s.M)); W, H = size[0] * over, size[1] * over; F = _frame(np.asarray(eye, float), at); q = (P - eye) @ F.T; k = H / 2 / math.tan(math.radians(fov) / 2)
        px = np.stack([W / 2 + q[:, 0] / q[:, 2] * k, H / 2 - q[:, 1] / q[:, 2] * k, q[:, 2]], 1); z = np.full((H, W), 1e9); idn = np.full((H, W), -1); ba = np.zeros((H, W, 3)); need, pic = (np.concatenate(q) for q in zip(*s.cut)); al = np.stack(s.alpha) if s.alpha else np.zeros((1, 2, 2)); draw = lambda p_, z_, i_, b_, w_, h_: _raster_cut(p_, T, z_, i_, b_, w_, h_, U.astype(float), need.astype(float), pic, al); draw(px, z, idn, ba, W, H)
        L = np.asarray(sun, float); L /= np.linalg.norm(L); G = _frame(L * 5, (0, 0, 0)); sq = (P - P.mean(0)) @ G.T; lo, hi = sq.min(0), sq.max(0); S = 1600; e = (hi - lo)[:2].max() * 1.02; spx = np.stack([(sq[:, 0] - lo[0]) / e * S, (sq[:, 1] - lo[1]) / e * S, sq[:, 2] - lo[2] + .1], 1); sz = np.full((S, S), 1e9); draw(spx, sz, np.full((S, S), -1), np.zeros((S, S, 3)), S, S)
        yy, xx = np.where(idn >= 0); t = T[idn[yy, xx]]; b = ba[yy, xx][..., None]; mix = lambda A: (A[t] * b).sum(1); n = mix(N); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; p = mix(P); c = mix(C).copy(); view = np.asarray(eye) - p; view /= np.linalg.norm(view, axis=1, keepdims=True)
        gl = np.full(len(p), .15); m = M[idn[yy, xx]]; u = mix(U)
        for i, (im, nm, g, tiled) in enumerate(s.tex):
            w = m == i; gl[w] = g
            for A, isn in ((im, False), (nm, True)):
                if A is None or not w.any(): continue
                h_, w_ = A.shape[:2]; X = u[w] * [w_, h_] - .5; i0 = np.floor(X).astype(int); f = X - i0; val = 0
                for dx in (0, 1):
                    for dy in (0, 1): val = val + A[(i0[:, 1] + dy) % h_ if tiled else np.clip(i0[:, 1] + dy, 0, h_ - 1), (i0[:, 0] + dx) % w_ if tiled else np.clip(i0[:, 0] + dx, 0, w_ - 1), :3] * ((f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]))[:, None]
                if not isn: c[w] *= val ** 2.2; continue
                tt = t[w]; e1, e2 = P[tt[:, 1]] - P[tt[:, 0]], P[tt[:, 2]] - P[tt[:, 0]]; d1, d2 = U[tt[:, 1]] - U[tt[:, 0]], U[tt[:, 2]] - U[tt[:, 0]]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
                Tn = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det; Bn = -(e2 * d1[:, :1] - e1 * d2[:, :1]) / det; nn = n[w]; Tn -= nn * (Tn * nn).sum(1, keepdims=True); Tn /= np.linalg.norm(Tn, axis=1, keepdims=True) + 1e-9; Bn -= nn * (Bn * nn).sum(1, keepdims=True); Bn /= np.linalg.norm(Bn, axis=1, keepdims=True) + 1e-9
                v = val * 2 - 1; r = Tn * v[:, :1] + Bn * v[:, 1:2] + nn * v[:, 2:3]; n[w] = r / (np.linalg.norm(r, axis=1, keepdims=True) + 1e-9)
        n = np.where((n * view).sum(1, keepdims=True) < 0, -n, n); sp_ = (p - P.mean(0)) @ G.T; lit = 0
        for ox in (-1.2, 0, 1.2):
            for oy in (-1.2, 0, 1.2):
                i = np.clip(((sp_[:, 0] - lo[0]) / e * S + ox).astype(int), 0, S - 1); j = np.clip(((sp_[:, 1] - lo[1]) / e * S + oy).astype(int), 0, S - 1); lit = lit + (sp_[:, 2] - lo[2] + .1 < sz[j, i] + .010) / 9
        h = L + view; h /= np.linalg.norm(h, axis=1, keepdims=True); d = np.clip(n @ L, 0, 1) * lit; amb = (.5 + .5 * n[:, 1])[:, None] * np.array([.42, .47, .55]) + (.5 - .5 * n[:, 1])[:, None] * np.array([.20, .17, .14]); spec = (np.clip((n * h).sum(1), 0, 1) ** (4 + 60 * gl) * gl * lit * (n @ L > 0))[:, None]; rim = ((1 - np.clip((n * view).sum(1), 0, 1)) ** 4 * gl * .5)[:, None]
        out = c * (d[:, None] * np.array([2.1, 1.95, 1.75]) + amb) + spec * 1.2 + rim * np.array([.5, .6, .75]); im = np.broadcast_to(np.asarray(sky) ** 2.2 * .8, (H, W, 3)).copy(); im[yy, xx] = out; im = im / (im + .75) * 1.62; im = np.clip(im, 0, 1) ** (1 / 2.2); return Image.fromarray((im * 255).astype(np.uint8)).resize(size, Image.LANCZOS)


def sheet(path, images, cols):
    w, h = images[0].size; rows = -(-len(images) // cols); S = Image.new('RGB', (w * cols, h * rows)); [S.paste(im, ((i % cols) * w, (i // cols) * h)) for i, im in enumerate(images)]; S.save(path, quality=90)
