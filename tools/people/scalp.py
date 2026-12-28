"""Hair painted on the scalp: hairlines, clipped cuts, waves, partings between braids.

The scalp has its own round chart: the crown in the middle, the forehead at the bottom. One pixel is about 0.8 mm."""
import numpy as np
from functools import lru_cache
import body, faces, mh, skin
from mh import BI, BODY, smooth
from skin import noise

SIZE, WIDE = 512, np.radians(128)  # the chart reaches this far from the crown
CENTRE = {'male': np.array([0, 1.672, .020]), 'female': np.array([0, 1.572, -.004])}
# Where the hair begins: height above the centre of the head (metres) at each angle from the front, in degrees.
LINE = {
    'male': ([0, 16, 30, 40, 47, 52, 56, 60, 66, 73, 78, 84, 92, 100, 107, 113, 124, 142, 160, 180], [.052, .051, .052, .054, .050, .034, .008, -.022, -.034, -.034, -.010, .004, .006, .002, -.016, -.036, -.052, -.062, -.066, -.067]),
    'female': ([0, 16, 30, 40, 46, 51, 55, 59, 64, 69, 74, 82, 90, 97, 103, 112, 126, 144, 162, 180], [.047, .046, .046, .047, .043, .030, .010, -.010, -.022, -.022, -.012, -.006, -.006, -.012, -.030, -.046, -.058, -.066, -.070, -.071]),
}


def polar(g, p):
    """Angle from the front (signed, left positive), angle from the crown, and height, of points round the head."""
    d = p - CENTRE[g]; tilt = np.radians(-12); d = np.stack([d[..., 0], d[..., 1], d[..., 2]], -1); r = np.linalg.norm(d, axis=-1) + 1e-9
    return np.arctan2(d[..., 0], d[..., 2]), np.arccos(np.clip(d[..., 1] / r, -1, 1)), d[..., 1]


def uv(g, p): t, f, _ = polar(g, p); return np.stack([.5 + .5 * f / WIDE * np.sin(t), .5 + .5 * f / WIDE * np.cos(t)], -1)


def inside(g, p):
    """Metres inside the hairline (negative on the face and neck)."""
    t, f, h = polar(g, p); a = np.degrees(np.abs(t)); return h - np.interp(a, *LINE[g])


def _hers():
    """The women's hairline as on the plotted heads, 7 mm inside it, where the painted baby hairs hand over."""
    import hers
    u = np.linspace(0, 240, 61); v = np.interp(u, [0, 25, 48, 66, 82, 92, 100, 112, 126, 146, 170, 250], [76, 74, 66, 52, 32, 16, 6, 0, -20, -40, -52, -56]) + 7; B = hers.heads()[1]; U = hers.Z()['U']; ok = np.isfinite(U[:, 0]) & (np.arange(len(U)) < int(hers.Z()['nh'])); from scipy.interpolate import LinearNDInterpolator as N; p = N(U[ok], B[ok])(np.stack([u, v], 1)); t, f, h = polar('female', hers.unfit(p)); ok = np.isfinite(h); a, h = np.degrees(np.abs(t[ok])), h[ok]; a[0] = 0; a = np.maximum.accumulate(a); return np.r_[a, 180], np.r_[h, h[-1]]


LINE['female'] = _hers()


class Scalp:
    """The chart as pixels: the point of the head under each one."""
    def __init__(s, g):
        import scipy.ndimage as nd
        from scipy.spatial import cKDTree
        s.g = g; p = faces.head(g)[:BODY]; m = skin.ISL == 0; q = skin.Q[m]; n = mh.normals(p, body.TRI); keep = (inside(g, p)[q] > -.045).any(1) & (np.abs(p[q][..., 0]).max(1) < (.082 if g == 'male' else .080)); t = mh.tris(q[keep]); used = np.unique(t); r = np.zeros(BODY, int); r[used] = np.arange(len(used)); s.P = skin.Paper(p[used], n[used], r[t], uv(g, p[used]), SIZE); s.q, s.n = s.P.q, s.P.n; s.t, s.f, s.h = polar(g, s.q); s.d = inside(g, s.q)

    def layer(s, density, height=0.0, shade=1.0, second=0.0, soft=.4): return s.P.layer(np.broadcast_to(height, s.d.shape).astype(float), np.broadcast_to(shade, s.d.shape) * (.25 + 0 * s.d + .75) , density, soft)


@lru_cache(None)
def scalp(g): return Scalp(g)


def edge(s, soft=.0035, rough=.0022, sharp=True):
    """The hairline: crisp where a barber lined it up, a little uneven otherwise."""
    d = s.d + noise(s.q, 260, 31) * (rough * (.35 if sharp else 1.0)); return smooth(-soft * .3, soft, d)


def cropped(g, fade=None, low=1.0, waves=False, seed=41):
    """Clipped hair: `fade` = (height where it starts, height where it is full) above the ears; `low` how dense the top is."""
    s = scalp(g); a = np.abs(np.degrees(s.t)); e = edge(s); dots = np.clip(.72 + .5 * noise(s.q, 1150, seed) + .25 * noise(s.q, 600, seed + 1), 0, 1); k = np.full(len(s.d), low)
    if fade: side = smooth(38, 62, a); k = k * (1 - side * (1 - smooth(fade[0], fade[1], s.h)))
    den = e * np.clip(k * 1.15 - (1 - dots) * (1.15 - k), 0, 1); h = noise(s.q, 900, seed + 2) * .00012; sh = 1 + .10 * noise(s.q, 800, seed + 3)
    if waves:
        c = CENTRE[g] + [0, .10, -.045]; r = np.linalg.norm(s.q - c, axis=1); w = np.sin((r + .0016 * noise(s.q, 60, seed + 5)) * 2 * np.pi / .0125); h = h + w * .00042 * den; sh = sh * (1 + .16 * w)
    return s.layer(den, h, sh)


def partings(g, id_, across, bold=1.0, width=.12, along=None, seed=51):
    """Scalp between rows of plaits. `across`: 0 in the middle of a row, 1 at a parting."""
    s = scalp(g); e = edge(s, .003, .0016); gap = smooth(1 - width - .10, 1 - width + .02, across); den = e * (1 - .86 * gap) * np.clip(.9 + .3 * noise(s.q, 900, seed), 0, 1); return s.layer(den, 0.0, 1 + .08 * noise(s.q, 700, seed + 1))


def slick(g, ties, curls=True, seed=61, part=None):
    """Hair gelled flat and pulled to one or two points on the chart, with the small hairs at the edge laid in swoops."""
    s = scalp(g); c = uv(g, s.q) * 2 - 1; ties = np.atleast_2d(np.asarray(ties, float)); k = np.argmin(np.stack([np.linalg.norm(c - t, axis=1) for t in ties]), 0) if part is None else (c[:, 0] < part).astype(int); d = c - ties[k]; a = np.arctan2(d[:, 0], d[:, 1]); r = np.linalg.norm(d, axis=1); n1 = noise(np.stack([a * .10, r * .012, k * .3], 1), 900, seed) * .6 + noise(np.stack([a * .10, r * .008, k * .3], 1), 2100, seed + 1) * .4
    den = edge(s, .004, .003, False); sh = 1 + .20 * n1; h = n1 * .00022 * den
    if part is not None: gap = np.exp(-((c[:, 0] - part) / .010) ** 2) * (c[:, 1] > -1); den = den * (1 - .9 * gap)
    if curls:
        t = np.degrees(s.t); lines = np.zeros(len(t))
        for sx in (1, -1):
            for t0, long_, up in ((30, .030, .010), (41, .034, .014), (50, .030, .016), (59, .034, .012)):
                f = np.linspace(0, 1, 60); T = np.radians(sx * (t0 + 14 * f * (long_ / .03))); out = -.012 * np.sin(np.pi * np.clip(f * 1.15, 0, 1)) ** .8 - .003 * f; from hair import on
                H0 = np.interp(np.abs(np.degrees(T)), *LINE[g]) + out; p = CENTRE[g] + np.stack([np.sin(T) * .085, H0, np.cos(T) * .085], 1); fi = np.arccos(np.clip((p - CENTRE[g])[:, 1] / np.linalg.norm(p - CENTRE[g], axis=1), -1, 1)); L, _ = on(g, np.stack([np.sin(T), np.cos(T)], 1) * (fi / WIDE)[:, None]); ok = np.isfinite(L[:, 0])
                if ok.sum() < 5: continue
                from scipy.spatial import cKDTree
                dd = cKDTree(L[ok]).query(s.q)[0]; lines = np.maximum(lines, np.exp(-(dd / .0013) ** 2) * .85 * np.clip(.6 + .6 * noise(s.q, 700, 77), 0, 1))
        den = np.maximum(den, lines)
    return s.layer(den, h, sh)


def receding(g, back=.30, seed=71):
    """An elder's hairline: bare on top, clipped hair round the sides and back."""
    s = scalp(g); c = uv(g, s.q) * 2 - 1; r = np.hypot(c[:, 0] * 1.05, (c[:, 1] - .12) * .92); ring = smooth(back, back + .16, r + .02 * noise(s.q, 60, seed)) * np.maximum(smooth(30, 62, np.abs(np.degrees(s.t))), 0); dots = np.clip(.72 + .5 * noise(s.q, 1150, seed) + .25 * noise(s.q, 600, seed + 1), 0, 1); return s.layer(edge(s, sharp=False) * np.clip(ring * .95 - (1 - dots) * .35, 0, 1), noise(s.q, 900, seed + 2) * .0001, 1 + .10 * noise(s.q, 800, seed + 3))
