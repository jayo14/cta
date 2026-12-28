"""Neck, shoulders and arms in a plain tee, measured on the turnaround picture, and how far any point is from head, ears and body (so hair can lie on them)."""
from common import *; from scipy.interpolate import PchipInterpolator as PC; import scipy.ndimage as nd
_y = np.array([-112, -117, -124, -132, -143, -151, -160, -175, -200, -235, -262, -300, -350, -400, -440.])[::-1]; _t = lambda a: PC(_y, np.array(a, float)[::-1])
W_ = _t([38, 48, 63, 81, 108, 126, 137, 145, 142, 134, 128, 121, 113, 108, 108]); FZ = _t([30, 42, 54, 64, 76, 83, 88, 95, 103, 109, 108, 101, 92, 87, 88]); BZ = _t([43, 48, 55, 63, 74, 80, 84, 88, 89, 87, 84, 78, 71, 68, 70]); drop = lambda f, v: 20 * f * sm(-215, -125, v)
ARM = np.array([[122, -206, -104], [146, -246, -105], [161, -300, -104], [167, -370, -100], [170, -440, -94.]]); ARMR = np.array([40, 42, 41, 37, 35.])


def ring(a, v, o=0.):  # lower in front, where the throat is, than on the shoulders
    c, s = np.cos(a), np.sin(a); f = sm(-.1, 1, c); n = 2.3; r = 1 / ((np.abs(s) / W_(v))**n + (np.abs(c) / np.where(c > 0, FZ(v), BZ(v)))**n)**(1 / n) + o; return np.stack([r * s, v - drop(f, v), -102 + r * c], -1)


def tee():
    a = np.linspace(0, 2 * np.pi, 241); vs = np.r_[np.linspace(-112, -168, 64), np.linspace(-170, -440, 70)]; A, Y = np.meshgrid(a, vs); m = len(a); i, j = np.meshgrid(np.arange(len(vs) - 1), np.arange(m - 1), indexing='ij'); q = (i * m + j).ravel(); F = np.stack([q, q + m, q + m + 1, q, q + m + 1, q + 1], 1).reshape(-1, 3); neck = -121 - 3 * np.clip(np.cos(a), 0, 1)**1.4
    X = ring(A, np.minimum(Y, neck[None]), .9); f = sm(-190, -260, Y); th = np.arctan2(X[..., 0], X[..., 2] + 102); X[..., 0] += .9 * np.sin(Y * .09 + th * 5) * f * np.abs(np.sin(th)); X[..., 2] += .8 * np.sin(Y * .07 - th * 6) * f; return (ring(A, Y, -1.3).reshape(-1, 3), F), (X.reshape(-1, 3), F), ring(a, neck, .9)


def head_field(S):
    """Distance from the head, positive outside, and the direction away from it."""
    gu, gv, r = S['gu'], S['gv'], S['r']; rs = nd.gaussian_filter(r, 4); G, H = np.meshgrid(gu, gv, indexing='ij'); P = np.stack([rs * np.sin(G / K), H, AXV(H) + rs * np.cos(G / K)], -1); N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9; o = np.stack([np.sin(G / K), 0 * G, np.cos(G / K)], -1); N *= np.sign((N * o).sum(-1, keepdims=True) + 1e-9); k = sm(90, 98, H)[..., None]; N = N * (1 - k) + np.array([0, 1., 0]) * k; N /= np.linalg.norm(N, axis=-1, keepdims=True)
    def f(X):
        v = np.clip(X[..., 1], gv[0], 98.5); u = np.arctan2(X[..., 0], X[..., 2] - AXV(v)) * K; q = [(u - gu[0]) / (gu[1] - gu[0]), (v - gv[0]) / (gv[1] - gv[0])]; at = lambda A: nd.map_coordinates(A, q, order=1, mode='nearest'); n = np.stack([at(N[..., i]) for i in range(3)], -1); g = np.hypot(X[..., 0], X[..., 2] - AXV(v)) - at(r); rad = np.maximum(np.hypot(n[..., 0], n[..., 2]), .12); d = g * rad; top = X[..., 1] - 98.5; return np.where(top > 0, np.maximum(d, top), d), n, u
    return f


def implicit(F, X, e=1.):
    g = np.stack([F(X + np.eye(3)[i] * e) - F(X - np.eye(3)[i] * e) for i in range(3)], -1) / (2 * e); m = np.linalg.norm(g, axis=-1) + 1e-6; return F(X) / m, g / m[..., None]


def torso(X):
    x, z = X[..., 0], X[..., 2] + 102; c = z / (np.hypot(x, z) + 1e-6); y = X[..., 1]; v = np.clip(y + drop(sm(-.1, 1, c), np.clip(y + 10, -440, -112)), -440, -108); vv = np.clip(v, -440, -112); n = 2.3; s = ((np.abs(x) / W_(vv))**n + (np.abs(z) / np.where(z > 0, FZ(vv), BZ(vv)))**n + 1e-9)**(1 / n) - 1; return s * 60 + np.clip(y + 112, 0, None)


def arms(X):
    p = X * [1, 1, 1.]; p = np.stack([np.abs(X[..., 0]), X[..., 1], X[..., 2]], -1); best = np.full(X.shape[:-1], 1e9)
    for a, b, ra, rb in zip(ARM[:-1], ARM[1:], ARMR[:-1], ARMR[1:]): d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); best = np.minimum(best, np.linalg.norm(p - a - t[..., None] * d, axis=-1) - ra - (rb - ra) * t - 4)
    return best


ears = lambda X: (np.sqrt((((np.stack([np.abs(X[..., 0]), X[..., 1], X[..., 2]], -1) - [73, -18, -76]) / [11, 28, 17])**2).sum(-1)) - 1) * 13


if os.environ.get('LIGHT'):  # in the game braids lie on her body there, a little clear of whatever she wears
    import sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import importlib.util as _u; _here = sys.modules.pop('body'); _s = _u.spec_from_file_location('body', os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/body.py'); _g = _u.module_from_spec(_s); sys.modules['body'] = _g; _s.loader.exec_module(_g); import drape as _d, hers as _h; _sdf, _ = _g.collider('female'); _D, _o, _hh = _sdf.d.astype(np.float64), np.asarray(_sdf.o, float), _sdf.h; _shift = _h.shift(); sys.modules['body'] = _here
    def torso(X): return np.where(X[..., 1] < -88, _d.fields(_D, _o, _hh, (np.asarray(X, float).reshape(-1, 3) / 1000 + _shift))[0].reshape(X.shape[:-1]) * 1000 - 13, 99.)
    arms = lambda X: np.full(X.shape[:-1], 99.)
    def implicit(F, X, e=1.):
        if F is not torso: g = np.stack([F(X + np.eye(3)[i] * e) - F(X - np.eye(3)[i] * e) for i in range(3)], -1) / (2 * e); m = np.linalg.norm(g, axis=-1) + 1e-6; return F(X) / m, g / m[..., None]
        d, n = _d.fields(_D, _o, _hh, np.asarray(X, float) / 1000 + _shift); return d * 1000 - 13, n
