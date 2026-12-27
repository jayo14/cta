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
    'male': ([0, 18, 34, 46, 56, 63, 69, 76, 84, 96, 108, 122, 140, 160, 180], [.052, .051, .053, .054, .046, .012, -.008, -.012, .010, .016, .004, -.028, -.052, -.060, -.062]),
    'female': ([0, 18, 34, 46, 56, 64, 71, 78, 86, 98, 110, 124, 142, 162, 180], [.050, .049, .050, .048, .040, .020, .000, -.002, .012, .016, .000, -.034, -.056, -.063, -.064]),
}


def polar(g, p):
    """Angle from the front (signed, left positive), angle from the crown, and height, of points round the head."""
    d = p - CENTRE[g]; tilt = np.radians(-12); d = np.stack([d[..., 0], d[..., 1], d[..., 2]], -1); r = np.linalg.norm(d, axis=-1) + 1e-9
    return np.arctan2(d[..., 0], d[..., 2]), np.arccos(np.clip(d[..., 1] / r, -1, 1)), d[..., 1]


def uv(g, p): t, f, _ = polar(g, p); return np.stack([.5 + .5 * f / WIDE * np.sin(t), .5 + .5 * f / WIDE * np.cos(t)], -1)


def inside(g, p):
    """Metres inside the hairline (negative on the face and neck)."""
    t, f, h = polar(g, p); a = np.degrees(np.abs(t)); return h - np.interp(a, *LINE[g])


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
