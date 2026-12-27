"""Sew flat pieces together on a body and let them hang: position-based dynamics in small steps (Macklin et al. 2019), with numba."""
import numpy as np
from numba import njit


@njit(cache=True, fastmath=True)
def _field(d, o, h, p, g):
    """Distance and its slope at p, by trilinear interpolation. Returns a large distance outside the grid."""
    nx, ny, nz = d.shape
    fx, fy, fz = (p[0] - o[0]) / h, (p[1] - o[1]) / h, (p[2] - o[2]) / h
    i, j, k = int(np.floor(fx)), int(np.floor(fy)), int(np.floor(fz))
    if i < 0 or j < 0 or k < 0 or i >= nx - 1 or j >= ny - 1 or k >= nz - 1: return 1.0
    a, b, c = fx - i, fy - j, fz - k
    c000, c100, c010, c110 = d[i, j, k], d[i + 1, j, k], d[i, j + 1, k], d[i + 1, j + 1, k]
    c001, c101, c011, c111 = d[i, j, k + 1], d[i + 1, j, k + 1], d[i, j + 1, k + 1], d[i + 1, j + 1, k + 1]
    x00, x10, x01, x11 = c000 + (c100 - c000) * a, c010 + (c110 - c010) * a, c001 + (c101 - c001) * a, c011 + (c111 - c011) * a
    y0, y1 = x00 + (x10 - x00) * b, x01 + (x11 - x01) * b
    g[2] = y1 - y0; g[1] = (x10 - x00) * (1 - c) + (x11 - x01) * c
    g[0] = ((c100 - c000) * (1 - b) + (c110 - c010) * b) * (1 - c) + ((c101 - c001) * (1 - b) + (c111 - c011) * b) * c
    l = np.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2) + 1e-12
    g[0] /= l; g[1] /= l; g[2] /= l
    return y0 + (y1 - y0) * c


@njit(cache=True, fastmath=True)
def run(x, v, ei, ej, rest, stiff, si, sj, close0, sew_from, sew_to, sdf, o, h, thick, mu, hold, hold_y, cling, pin, home, floor, frames, sub, dt, grav, drag, start, cell, tri, push):
    """`push`: a light pressure from within (m/s2 per point) that keeps sleeves, legs and skirts from folding flat. `hold`: how firmly a point keeps to the height hold_y (waistbands). `cling`: how firmly it is drawn onto the body (elastic, belts, cuffs). `pin`: points that stay at `home`."""
    n = len(x); g = np.zeros(3); hs = dt / sub; prev = np.empty_like(x); N = np.zeros((n, 3))
    for f in range(frames):
        N[:] = 0
        for q in range(len(tri)):
            a, b, c = tri[q, 0], tri[q, 1], tri[q, 2]; ux, uy, uz = x[b, 0] - x[a, 0], x[b, 1] - x[a, 1], x[b, 2] - x[a, 2]; wx, wy, wz = x[c, 0] - x[a, 0], x[c, 1] - x[a, 1], x[c, 2] - x[a, 2]
            for i in (a, b, c): N[i, 0] += uy * wz - uz * wy; N[i, 1] += uz * wx - ux * wz; N[i, 2] += ux * wy - uy * wx
        for i in range(n):
            l = np.sqrt(N[i, 0] ** 2 + N[i, 1] ** 2 + N[i, 2] ** 2) + 1e-12
            for a in range(3): N[i, a] *= push[i] / l
        t = start + f; sew = min(1.0, max(0.0, (t - sew_from) / max(1.0, sew_to - sew_from)))
        G = grav * min(1.0, max(0.12, (t - sew_from) / max(1.0, sew_to - sew_from)))
        for s in range(sub):
            k = 1.0 - drag * hs
            for i in range(n):
                for a in range(3):
                    v[i, a] *= k; prev[i, a] = x[i, a]
                    v[i, a] += N[i, a] * hs
                v[i, 1] -= G * hs
                sp = np.sqrt(v[i, 0] ** 2 + v[i, 1] ** 2 + v[i, 2] ** 2)
                if sp > 3.0:
                    for a in range(3): v[i, a] *= 3.0 / sp
                for a in range(3): x[i, a] += v[i, a] * hs
            # seams draw together, then stay together
            for c in range(len(si)):
                i, j = si[c], sj[c]; dx, dy, dz = x[j, 0] - x[i, 0], x[j, 1] - x[i, 1], x[j, 2] - x[i, 2]
                l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12; want = close0[c] * (1 - sew) ** 1.5
                if l > want:
                    q = .5 * (l - want) / l * (0.25 if sew < 1 else 1.0); x[i, 0] += dx * q; x[i, 1] += dy * q; x[i, 2] += dz * q; x[j, 0] -= dx * q; x[j, 1] -= dy * q; x[j, 2] -= dz * q
            for c in range(len(ei)):
                i, j = ei[c], ej[c]; dx, dy, dz = x[j, 0] - x[i, 0], x[j, 1] - x[i, 1], x[j, 2] - x[i, 2]
                l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12; q = .5 * (l - rest[c]) / l * stiff[c]; x[i, 0] += dx * q; x[i, 1] += dy * q; x[i, 2] += dz * q; x[j, 0] -= dx * q; x[j, 1] -= dy * q; x[j, 2] -= dz * q
            for i in range(n):
                if hold[i] > 0: x[i, 1] += (hold_y[i] - x[i, 1]) * hold[i]
                d = _field(sdf, o, h, x[i], g)
                if cling[i] > 0 and thick[i] < d < .07:
                    pull = (d - thick[i]) * cling[i]
                    for a in range(3): x[i, a] -= g[a] * pull
                if d < thick[i]:
                    pen = min(thick[i] - d, .02)
                    for a in range(3): x[i, a] += g[a] * pen
                    # friction: the part of this step's slide that the contact can hold back
                    tx, ty, tz = x[i, 0] - prev[i, 0], x[i, 1] - prev[i, 1], x[i, 2] - prev[i, 2]; dn = tx * g[0] + ty * g[1] + tz * g[2]
                    tx -= dn * g[0]; ty -= dn * g[1]; tz -= dn * g[2]; l = np.sqrt(tx * tx + ty * ty + tz * tz) + 1e-12; m = min(1.0, mu * (pen + 2e-5) / l)
                    x[i, 0] -= tx * m; x[i, 1] -= ty * m; x[i, 2] -= tz * m
                if pin[i]:
                    for a in range(3): x[i, a] = home[i, a]
                if x[i, 1] < floor:
                    x[i, 1] = floor; x[i, 0] = prev[i, 0] + (x[i, 0] - prev[i, 0]) * .3; x[i, 2] = prev[i, 2] + (x[i, 2] - prev[i, 2]) * .3
            for i in range(n):
                for a in range(3): v[i, a] = (x[i, a] - prev[i, a]) / hs
        if cell > 0 and t >= sew_to: _apart(x, v, cell, ei, ej)
    return x


@njit(cache=True, fastmath=True)
def _apart(x, v, r, ei, ej):
    """Keep layers of the same cloth from passing through each other: points closer than r push apart (neighbours in the weave are further than that anyway)."""
    n = len(x); inv = 1.0 / r; size = 1 << 16; head = np.full(size, -1, np.int32); nxt = np.full(n, -1, np.int32)
    def_key = np.empty((n, 3), np.int32)
    for i in range(n):
        a, b, c = int(np.floor(x[i, 0] * inv)), int(np.floor(x[i, 1] * inv)), int(np.floor(x[i, 2] * inv)); def_key[i, 0], def_key[i, 1], def_key[i, 2] = a, b, c
        k = ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & (size - 1); nxt[i] = head[k]; head[k] = i
    for i in range(n):
        for da in (-1, 0, 1):
            for db in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    k = (((def_key[i, 0] + da) * 73856093) ^ ((def_key[i, 1] + db) * 19349663) ^ ((def_key[i, 2] + dc) * 83492791)) & (size - 1); j = head[k]
                    while j >= 0:
                        if j > i:
                            dx, dy, dz = x[j, 0] - x[i, 0], x[j, 1] - x[i, 1], x[j, 2] - x[i, 2]; l2 = dx * dx + dy * dy + dz * dz
                            if 1e-10 < l2 < r * r:
                                l = np.sqrt(l2); q = .25 * (r - l) / l; x[i, 0] -= dx * q; x[i, 1] -= dy * q; x[i, 2] -= dz * q; x[j, 0] += dx * q; x[j, 1] += dy * q; x[j, 2] += dz * q
                        j = nxt[j]


@njit(cache=True)
def fields(d, o, h, X):
    """Distance and slope at many points."""
    n = len(X); D = np.zeros(n); G = np.zeros((n, 3)); g = np.zeros(3)
    for i in range(n): D[i] = _field(d, o, h, X[i], g); G[i] = g
    return D, G
