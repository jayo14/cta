"""Tubes, plaits, curls and fine hairs as plain arrays (points, triangles, picture coordinates)."""
from common import *


def frames(C):
    t = np.gradient(C, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; u = np.cross(t, [.3, .2, 1.]); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; return t, u, np.cross(t, u)


def grid(n, m, base=0):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m), indexing='ij'); q = (i * (m + 1) + j).ravel() + base; w = m + 1; return np.stack([q, q + 1, q + w + 1, q, q + w + 1, q + w], 1).reshape(-1, 3)


def tube(C, r, sides=8, at=(0., 0.), scale=60.):
    C = np.asarray(C, float); _, u, w = frames(C); a = np.arange(sides + 1) / sides * 2 * np.pi; r = np.broadcast_to(r, len(C)); V = C[:, None] + (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None]) * r[:, None, None]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    return V.reshape(-1, 3), grid(len(C), sides), np.stack(np.broadcast_arrays(a[None] / (2 * np.pi) + at[0], L[:, None] / scale + at[1]), -1).reshape(-1, 2)


def join(parts):
    V, F, T, b = [], [], [], 0
    for v, f, t in parts: V.append(v); F.append(np.asarray(f) + b); T.append(t); b += len(v)
    return np.concatenate(V), np.concatenate(F), np.concatenate(T)


def plait(C, up, R, pitch=3.1, fine=9, sides=8, at=(0., 0.)):
    """Three strands plaited along C. `up`: away from the head; R: half the width at each point; pitch: length of one turn, in half widths."""
    C = np.asarray(C, float); up = np.broadcast_to(up, C.shape).astype(float); R = np.broadcast_to(R, len(C)).astype(float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; s = [0.]
    while s[-1] < L[-1]: s.append(s[-1] + max(.5, np.interp(s[-1], L, R)) * pitch / fine)
    s = np.minimum(np.array(s), L[-1]); I = lambda A: np.stack([np.interp(s, L, A[:, k]) for k in range(3)], 1); c, u, k = I(C), I(up), np.interp(s, L, R); t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; u -= t * (u * t).sum(1, keepdims=True); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; w = np.cross(t, u); ph = np.arange(len(s)) / fine
    return join([tube(c + w * (np.sin(2 * np.pi * (ph + j / 3)) * k * .60)[:, None] + u * (np.sin(4 * np.pi * (ph + j / 3)) * k * .38)[:, None], k * .455, sides, (at[0] + j * .31, at[1] + j * .4)) for j in range(3)])


def wisps(C, w):
    """Single hairs: flat ribbons narrowing to a point. C: hairs x points x 3."""
    n, m = C.shape[:2]; t = np.gradient(C, axis=1); s = np.linspace(0, 1, m); side = np.cross(t, [.2, .3, 1.]); side /= np.linalg.norm(side, axis=2, keepdims=True) + 1e-9; W = np.broadcast_to(np.asarray(w, float).reshape(-1, 1), (n, 1)) * (1 - s[None]**2 * .9); V = np.stack([C - side * W[..., None], C + side * W[..., None]], 2).reshape(-1, 3); q = grid(m, 1); F = (q[None] + (np.arange(n) * 2 * m)[:, None, None]).reshape(-1, 3); return V, F, np.stack(np.broadcast_arrays(np.array([0, .02])[None, None], (s * .3)[None, :, None] + np.arange(n)[:, None, None] * .13), -1).reshape(-1, 2)


def tubes(C, r, sides=4, seed=0):
    """Many tubes of the same number of points at once. C: tubes x points x 3; r: the same without the last axis."""
    n, m = C.shape[:2]; t = np.gradient(C, axis=1); t /= np.linalg.norm(t, axis=2, keepdims=True) + 1e-9; u = np.cross(t, [.3, .2, 1.]); u /= np.linalg.norm(u, axis=2, keepdims=True) + 1e-9; w = np.cross(t, u); a = np.arange(sides + 1) / sides * 2 * np.pi; V = C[:, :, None] + (np.cos(a)[None, None, :, None] * u[:, :, None] + np.sin(a)[None, None, :, None] * w[:, :, None]) * r[:, :, None, None]
    F = (grid(m, sides)[None] + (np.arange(n) * m * (sides + 1))[:, None, None]).reshape(-1, 3); g = np.random.default_rng(seed).uniform(0, 1, (n, 1, 1)); T = np.stack(np.broadcast_arrays(a[None, None] / 6.28 * .3 + g, np.linspace(0, .8, m)[None, :, None] + g * 3), -1); return V.reshape(-1, 3), F, T.reshape(-1, 2)
