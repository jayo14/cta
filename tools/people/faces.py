"""Faces: the people's features, eyes, lashes and mouth, and the painting of skin, brows, beards and make-up.

Every layer has the four channels of the clothes: normal x, normal y, shade, mask. Colours are added by the game."""
import numpy as np
from functools import lru_cache
from scipy.spatial import cKDTree
from PIL import Image
import body, mh, skin
from bake import ao
from mh import BI, BODY, W22, smooth
from skin import LID, LIP, noise

both_ = lambda k, w: {f'l-{k}': w, f'r-{k}': w}


def _mix(*d):
    out = {}
    for a in d: out.update(a)
    return out


# Twelve young faces each, then grown-ups and elders. Weights are MakeHuman's own sliders.
YOUNG = {
    'female': [
        _mix({'head-oval': .5, 'nose-scale-horiz-decr': .35, 'mouth-scale-horiz-incr': .15, 'chin-width-decr': .3}, both_('eye-scale-incr', .35), both_('cheek-bones-incr', .3)),
        _mix({'head-round': .55, 'nose-point-up': .25, 'mouth-lowerlip-volume-incr': .35, 'mouth-upperlip-volume-incr': .3}, both_('eye-scale-incr', .5), both_('cheek-volume-incr', .4)),
        _mix({'head-invertedtriangular': .45, 'nose-width1-decr': .4, 'nose-scale-horiz-decr': .25, 'mouth-cupidsbow-incr': .4}, both_('eye-corner2-up', .5), both_('cheek-bones-incr', .5)),
        _mix({'head-diamond': .4, 'nose-volume-incr': .15, 'mouth-scale-horiz-incr': .35, 'chin-height-decr': .2}, both_('eye-scale-incr', .25), both_('eye-corner2-up', .25)),
        _mix({'head-oval': .3, 'nose-scale-vert-decr': .3, 'nose-flaring-incr': .2, 'mouth-upperlip-volume-incr': .5, 'mouth-lowerlip-volume-incr': .4}, both_('eye-height2-incr', .3), both_('cheek-volume-incr', .2)),
        _mix({'head-square': .25, 'forehead-scale-vert-decr': .3, 'nose-hump-decr': .3, 'mouth-scale-horiz-decr': .2, 'chin-prominent-incr': .2}, both_('eye-scale-incr', .4), both_('eye-trans-out', .2)),
        _mix({'head-round': .3, 'forehead-nubian-incr': .3, 'nose-scale-horiz-decr': .15, 'mouth-lowerlip-height-incr': .3}, both_('eye-corner1-down', .3), both_('cheek-inner-decr', .3)),
        _mix({'head-triangular': .2, 'nose-greek-incr': .15, 'nose-scale-horiz-decr': .45, 'mouth-cupidsbow-incr': .3, 'chin-width-decr': .15}, both_('eye-scale-incr', .3), both_('eye-height1-incr', .2)),
        _mix({'head-oval': .6, 'nose-point-width-incr': .25, 'mouth-scale-horiz-incr': .3, 'mouth-lowerlip-volume-incr': .5, 'chin-jaw-drop-decr': .2}, both_('eye-corner2-up', .35), both_('cheek-trans-up', .3)),
        _mix({'head-round': .4, 'head-fat-incr': .35, 'nose-volume-incr': .25, 'mouth-dimples-in': .5}, both_('eye-scale-incr', .3), both_('cheek-volume-incr', .6)),
        _mix({'head-rectangular': .2, 'head-scale-vert-incr': .15, 'nose-width2-decr': .3, 'mouth-upperlip-volume-incr': .25, 'chin-width-decr': .4}, both_('eye-trans-in', .1), both_('cheek-bones-incr', .6)),
        _mix({'head-diamond': .25, 'nose-point-up': .4, 'nose-scale-vert-decr': .2, 'mouth-scale-horiz-incr': .1, 'mouth-upperlip-height-incr': .3}, both_('eye-scale-incr', .55), both_('eye-corner2-up', .2)),
    ],
    'male': [
        _mix({'head-oval': .35, 'nose-scale-horiz-decr': .2, 'chin-prominent-incr': .2}, both_('eye-scale-incr', .2), both_('cheek-bones-incr', .2)),
        _mix({'head-square': .5, 'chin-width-incr': .35, 'nose-volume-incr': .2, 'mouth-scale-horiz-incr': .2}, both_('cheek-bones-incr', .3)),
        _mix({'head-invertedtriangular': .35, 'nose-width1-decr': .4, 'nose-scale-horiz-decr': .3, 'chin-width-decr': .2}, both_('eye-corner2-up', .3), both_('cheek-inner-decr', .4)),
        _mix({'head-round': .5, 'nose-flaring-incr': .3, 'mouth-lowerlip-volume-incr': .35, 'chin-height-decr': .2}, both_('eye-scale-incr', .35), both_('cheek-volume-incr', .4)),
        _mix({'head-rectangular': .4, 'forehead-scale-vert-incr': .25, 'nose-greek-incr': .2, 'chin-prominent-incr': .3}, both_('eye-corner1-down', .2), both_('cheek-bones-incr', .4)),
        _mix({'head-diamond': .4, 'nose-hump-incr': .2, 'mouth-scale-horiz-incr': .3, 'mouth-upperlip-volume-incr': .2}, both_('cheek-bones-incr', .5)),
        _mix({'head-oval': .5, 'nose-point-width-incr': .3, 'nose-scale-horiz-incr': .15, 'mouth-upperlip-volume-incr': .4, 'mouth-lowerlip-volume-incr': .3}, both_('eye-height2-incr', .25)),
        _mix({'head-triangular': .25, 'head-fat-incr': .3, 'nose-volume-incr': .3, 'mouth-dimples-in': .4}, both_('eye-scale-incr', .25), both_('cheek-volume-incr', .5)),
        _mix({'head-square': .25, 'forehead-nubian-incr': .3, 'nose-scale-vert-incr': .2, 'chin-cleft-incr': .3, 'chin-jaw-drop-incr': .15}, both_('eye-trans-in', .15), both_('cheek-inner-decr', .3)),
        _mix({'head-oval': .2, 'nose-scale-horiz-decr': .35, 'nose-point-up': .2, 'mouth-scale-horiz-decr': .15, 'chin-width-decr': .3}, both_('eye-scale-incr', .4), both_('eye-corner2-up', .2)),
        _mix({'head-round': .25, 'forehead-scale-vert-decr': .2, 'nose-flaring-incr': .15, 'chin-width-incr': .2, 'mouth-lowerlip-height-incr': .3}, both_('eye-bag-incr', .15), both_('eye-scale-incr', .15)),
        _mix({'head-rectangular': .2, 'head-scale-horiz-decr': .2, 'nose-width2-decr': .35, 'chin-prominent-incr': .35, 'mouth-cupidsbow-incr': .3}, both_('eye-corner2-up', .4), both_('cheek-bones-incr', .3)),
    ],
}
GROWN = {
    'female': [(.30, _mix({'head-round': .4, 'head-fat-incr': .5, 'neck-double-incr': .4, 'mouth-laugh-lines-in': .4}, both_('cheek-volume-incr', .5))), (.34, _mix({'head-oval': .4, 'nose-volume-incr': .2, 'mouth-laugh-lines-in': .3}, both_('cheek-bones-incr', .4))),
               (.66, _mix({'head-fat-incr': .3, 'mouth-laugh-lines-in': .5}, both_('eye-bag-incr', .4))), (.72, _mix({'head-diamond': .3, 'mouth-laugh-lines-in': .4}, both_('cheek-bones-incr', .5)))],
    'male': [(.28, _mix({'head-square': .4, 'head-fat-incr': .35, 'mouth-laugh-lines-in': .3, 'chin-width-incr': .2}, both_('eye-bag-incr', .3))), (.32, _mix({'head-rectangular': .3, 'nose-volume-incr': .3, 'mouth-laugh-lines-in': .4}, both_('cheek-bones-incr', .3))), (.38, _mix({'head-round': .5, 'head-fat-incr': .7, 'neck-double-incr': .6, 'nose-flaring-incr': .3}, both_('cheek-volume-incr', .4))),
             (.66, _mix({'head-oval': .4, 'mouth-laugh-lines-in': .5}, both_('eye-bag-incr', .5), both_('cheek-inner-decr', .4))), (.72, _mix({'head-square': .3, 'head-fat-incr': .4, 'mouth-laugh-lines-in': .5, 'nose-volume-incr': .4}, both_('eye-bag-incr', .5)))],
}
APART = 1.75  # how far the faces above are pushed from the average
BASE = {'female': _mix({'chin-width-decr': .25, 'chin-jaw-drop-decr': .25, 'head-oval': .15, 'eyebrows-angle-down': .3, 'eyebrows-trans-up': .2, 'nose-scale-horiz-decr': .1, 'neck-scale-horiz-decr': .15}, both_('eye-scale-incr', .25), both_('eye-height2-decr', .25)), 'male': both_('eye-height2-decr', .15)}
SMILE = {'female': {'mouth-corner-puller': .55, 'eyebrows-left-inner-up': .5, 'eyebrows-right-inner-up': .5, 'mouth-cupidsbow-incr': .15}, 'male': {'mouth-corner-puller': .34, 'eyebrows-left-inner-up': .25, 'eyebrows-right-inner-up': .25}}
MOVES = {'blink': {'eye-left-closure': 1.0, 'eye-right-closure': 1.0}, 'talk': {'mouth-open': .55, 'mouth-part-later': .25}, 'smile': {'mouth-corner-puller': .55, 'mouth-elevation': .1}}


def count(g): return len(YOUNG[g]) + len(GROWN[g])


@lru_cache(None)
def raw(g, k=None, move=None):
    """All MakeHuman vertices with face k (None: the plain form), optionally with a movement of the face added."""
    d = dict(body.FORM[g]); e = dict(d.get('extra', {})); age = 0.0
    if k is not None: e.update(SMILE[g]); (age, more) = (0.0, YOUNG[g][k]) if k < len(YOUNG[g]) else GROWN[g][k - len(YOUNG[g])]; e.update({n: e.get(n, 0) + w * (APART if k < len(YOUNG[g]) else 1.2) for n, w in more.items()}); e.update({n: e.get(n, 0) + w for n, w in BASE[g].items()})
    else: e.update(body.FACE)
    if move: e.update({n: e.get(n, 0) + w for n, w in MOVES[move].items()})
    d['extra'] = e; v = mh.shape(g, age=age, **d) if k is not None else mh.shape(g, **d); return mh.relax_hands(v)


def head(g, k=None, move=None):
    """Posed vertices whose head has face k, standing on the neck of the plain form."""
    P = body.pose(g); base = P(raw(g)); p = P(raw(g, k, move)); w = _headness(g)[:, None]
    # age and weight move the whole body; only the head is wanted, hung from the same place on the neck
    return base + w * (p - _anchor(g, p) - base + _anchor(g, base))


def _anchor(g, p):
    m = _ring_at(g); return p[m].mean(0)


@lru_cache(None)
def _ring_at(g):
    p = body.figure(g)[:BODY]; J = body.pose(g).J; w = W22[:BODY, BI['neck']]; f = np.zeros(BODY, bool); f[skin.Q[skin.zones(g)[0]]] = True; return np.where(f & (w > .4) & (np.abs(p[:, 1] - (J[BI['neck'], 1] * .45 + J[BI['head'], 1] * .55)) < .012))[0]


@lru_cache(None)
def _headness(g):
    """1 on the head, fading to 0 down the neck."""
    p = body.figure(g); J = body.pose(g).J; lo = J[BI['neck'], 1] + .01; hi = J[BI['head'], 1] - (.055 if g == 'male' else .05); m = np.abs(p[:, 0]) < .14; return smooth(lo, hi, p[:, 1] + .25 * np.clip(-(p[:, 2] - J[BI['head'], 2]), 0, .1)) * m


# ------------------------------------------------------------------ eyes, lashes, mouth
def eyes(g, v, rings=6, segs=20, cap=74):
    """Two eyeballs (only the part that can be seen): positions, uv round the pupil (radius 1 = 60 degrees), triangles."""
    e, _, _ = mh.fit(v, 'proxies/eyes_low-poly.pack'); P = body.pose(g); e = P.apply((e - P.off) * P.k, np.tile(np.eye(22)[BI['head']], (len(e), 1))); X, U, T = [], [], []; n = 0; lid = P(v)[np.concatenate(_loops()[:2])]
    for sx in (1, -1):
        q = e[e[:, 0] * sx > 0]; c = (q.min(0) + q.max(0)) / 2; rim = lid[np.sign(lid[:, 0]) == sx]; far = np.linalg.norm(rim - c, axis=1); r = np.percentile(far, 12) - .0004; a = np.radians(np.linspace(0, cap, rings + 1)); t = np.arange(segs) / segs * 2 * np.pi; out = np.radians(3.0) * sx
        x = [np.array([[0, 0, 1.0]])] + [np.stack([np.sin(k) * np.cos(t), np.sin(k) * np.sin(t), np.full(segs, np.cos(k))], 1) for k in a[1:]]; u = [np.array([[.5, .5]])] + [np.stack([.5 + .5 * k / np.radians(60) * np.cos(t), .5 + .5 * k / np.radians(60) * np.sin(t)], 1) for k in a[1:]]; d = np.concatenate(x)
        d[:, 2] += .035 * np.exp(-((np.arccos(np.clip(d[:, 2], -1, 1)) / .42) ** 4)); R = np.array([[np.cos(out), 0, np.sin(out)], [0, 1, 0], [-np.sin(out), 0, np.cos(out)]]); X.append(c + r * d @ R.T); U.append(np.concatenate(u))
        f = [[n, n + 1 + i, n + 1 + (i + 1) % segs] for i in range(segs)]
        for j in range(rings - 1): o = n + 1 + j * segs; f += [w for i in range(segs) for w in ([o + i, o + segs + i, o + segs + (i + 1) % segs], [o + i, o + segs + (i + 1) % segs, o + (i + 1) % segs])]
        T.append(np.array(f)); n += len(d)
    return np.concatenate(X), np.concatenate(U), np.concatenate(T)


@lru_cache(None)
def _loops():
    """The rims of the lids (ring 3) and of the mouth (ring 0), in order round the opening. Left eye, right eye, mouth."""
    p = body.figure('female')[:BODY]; f0 = np.zeros(BODY, bool); f0[skin.Q[skin.ISL == 0]] = True; out = []
    for m in ((LID == 2) & (p[:, 0] > 0), (LID == 2) & (p[:, 0] < 0), LIP == 0):
        i = np.where(m & f0)[0]; c = p[i].mean(0); a = np.arctan2(p[i, 1] - c[1], p[i, 0] - c[0]); out.append(i[np.argsort(a)])
    return out


def lashes(g, p, long_=.0085, n=15):
    """Curved strips along the upper lids. uv: across in lashes, along from root to tip."""
    X, U, T = [], [], []; k = 0; ups = _loops()[:2]
    for sx, i in zip((1, -1), ups):
        q = p[i]; c = q.mean(0); s = (q[:, 0] - q[:, 0].min()) / np.ptp(q[:, 0]); lo, hi = i[np.argmin(q[:, 0] * sx)], i[np.argmax(q[:, 0] * sx)]; line = p[lo, 1] + (p[hi, 1] - p[lo, 1]) * np.abs(q[:, 0] - p[lo, 0]) / abs(p[hi, 0] - p[lo, 0]); up = i[q[:, 1] > line - 1e-5]; o = up[np.argsort(p[up, 0] * sx)]; b = p[o]; t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(b, axis=0), axis=1))]; w = np.linspace(0, t[-1], n); b = np.stack([np.interp(w, t, b[:, j]) for j in range(3)], 1); f = w / t[-1]
        L = long_ * (.35 + .65 * np.sin(np.pi * np.clip(f, .02, 1) ** 1.6 * .82) ** .7); d = np.stack([sx * (f - .35) * .8, .25 + 0 * f, 1.0 + 0 * f], 1); d /= np.linalg.norm(d, axis=1, keepdims=True); mid = b + d * (L * .55)[:, None] + [0, .0006, 0]; tip = b + d * (L * .85)[:, None] + np.outer(L * .55, [0, 1, 0])
        X.append(np.concatenate([b, mid, tip])); U.append(np.concatenate([np.stack([f * 26, np.full(n, h)], 1) for h in (0, .5, 1)])); T += [w_ for r in (0, 1) for j in range(n - 1) for a_ in [k + r * n + j] for w_ in ([a_, a_ + 1, a_ + n + 1], [a_, a_ + n + 1, a_ + n])]; k += 3 * n
    return np.concatenate(X), np.concatenate(U), np.array(T)


def mouth(p):
    """The dark behind the lips, and a row of upper teeth."""
    i = _loops()[2]; q = p[i]; c = q.mean(0); inn = (q - c) * [.92, 1.1, 1] + c - [0, 0, .010]; back = np.array([c + [0, 0, -.026]]); n = len(i); X = np.concatenate([q, inn, back]); T = [w for j in range(n) for a, b in [(j, (j + 1) % n)] for w in ([a, b, n + b], [a, n + b, n + a], [n + a, n + b, 2 * n])]
    w = np.ptp(q[:, 0]) * .40; t = np.linspace(-1, 1, 11); arc = np.stack([w * t, np.full(11, c[1] + .0062), c[2] - .0065 - .012 * t ** 2], 1); teeth = np.concatenate([arc, arc - [0, .0078, -.0008]]); return X, np.array(T), teeth, np.array([w for j in range(10) for w in ([j, 11 + j, 12 + j], [j, 12 + j, j + 1])])


# ------------------------------------------------------------------ painting
SIZE = 1024


@lru_cache(None)
def paper(g, old=False, N=SIZE):
    s = skin.build(); k = len(YOUNG[g]) + (3 if g == 'male' else 2) if old else None; p = head(g, k)[:BODY]; n = mh.normals(p, body.TRI); P = skin.Paper(p[s.src], n[s.src], s.tri[s.chart[s.tri[:, 0]] == 0], s.uv, N); P.lip, P.lid = P.mix(s.lip), P.mix(s.lid); P.p, P.nv = p, n; P.g = g; hd = np.where(s.chart == 0)[0]
    ey = p[_loops()[0]]; P.eye = np.array([ey[:, 0].mean(), ey[:, 1].mean(), ey[:, 2].max()]); P.eyew = np.ptp(ey[:, 0]) / 2; m = p[_loops()[2]]; P.mouth = m.mean(0); P.mw = np.ptp(m[:, 0]) / 2; f0 = np.abs(p[:, 0]) < .004; nose = p[f0 & (p[:, 1] < P.eye[1]) & (p[:, 1] > P.mouth[1])]; P.nose = nose[nose[:, 2].argmax()]
    return P


@lru_cache(None)
def open_sky(g, old=False):
    s = skin.build(); P = paper(g, old); t = body.TRI; return ao(P.p, P.nv, t, rays=72, size=420)[s.src]


def paint_skin(g, old=False):
    """Pores, lip lines, the shade of hollows, and where the lips are (the mask runs from their edge to the line of the mouth)."""
    P = paper(g, old); q, n = P.q, P.n; x, y, z = q.T; ax = np.abs(x); ex, ey, ez = P.eye; my = P.mouth[1]; ny = P.nose[1]; u = P.eyew / .013
    lips = np.clip((9 - P.lip) / 9, 0, 1) * (P.lip < 20); on = smooth(.05, .16, lips); face = smooth(.02, .05, z)
    pores = noise(q, 900, 1) * .6 + noise(q, 1700, 2) * .4; h = pores * .000028 * (1 - on) * (.4 + .6 * face)
    h += on * .00009 * noise(np.stack([x * 1.0, y * .16, z * .3], 1), 850, 5) - .00012 * on * np.exp(-((lips - .10) / .05) ** 2)
    g_ = lambda cx, cy, sx, sy: np.exp(-(((ax - cx) / (sx * u)) ** 2 + ((y - cy) / (sy * u)) ** 2)) * face
    ao_ = P.mix(open_sky(g, old)); sh = .30 + .74 * smooth(.02, .80, ao_)
    sh *= 1 + .05 * noise(q, 26, 3, 2) + .030 * noise(q, 120, 4) + .02 * pores
    sh *= 1 - .16 * g_(ex, ey - .004, .020, .011) - .10 * g_(ex, ey + .010, .020, .007)   # round the eyes
    sh *= 1 + .085 * g_(.0, ey + .038, .030, .018) + .075 * g_(ex + .013, ey - .024, .014, .011) + .10 * g_(0, ny + .016, .0055, .018) + .05 * g_(0, my - .031, .011, .008)   # where faces catch light
    sh *= 1 - .10 * g_(P.mw + .004, my, .006, .010) - .10 * smooth(.0, .02, P.p[:, 1].min() * 0 + (my - .045 - y)) * face
    # rims of the lids, the crease above them, the line of the mouth
    sh *= 1 - .62 * smooth(4.4, 2.6, P.lid) - .20 * np.exp(-((P.lid - 7.6) / 1.0) ** 2) * (y > ey) * face; sh *= 1 - .70 * smooth(1.6, .2, P.lip)
    if old:
        w = noise(q, 30, 8) * .0016; f = y - (ey + .030 * u); lines = sum(np.exp(-((f - k * .0088 * u + w * 1.2 + .010 * (ax / .05) ** 2) / .0011) ** 2) for k in range(4)) * smooth(.052, .034, ax) * face; crow = sum(np.exp(-(((y - ey) - (ax - ex - .016 * u) * s) / .0009) ** 2) for s in (-.55, -.1, .35)) * smooth(ex + .015 * u, ex + .019 * u, ax) * smooth(ex + .036 * u, ex + .026 * u, ax) * face
        fd = np.clip((ny + .004 - y) / (ny + .004 - my), 0, 1.4); fold = np.exp(-(((ax - (P.mw * .66 + .0165 * fd ** 1.5)) / (.0017 + .0008 * fd)) ** 2)) * smooth(my - .010, my + .002, y) * smooth(ny + .009, ny, y) * face * .75; bag = np.exp(-((y - (ey - .0125 * u - .25 * (ax - ex) ** 2 / .02)) / .0012) ** 2) * smooth(.017 * u, .008 * u, np.abs(ax - ex)) * face
        k = np.clip(lines * .8 + crow * .8 + fold * 1.1 + bag * .8, 0, 1.2); h -= k * .00042; sh *= 1 - .20 * k; sh *= 1 + .05 * noise(q, 60, 9, 2)
    return P.layer(h, sh, lips, .6)


def _brow(g, old, k):
    """How dark a painted brow is on every pixel of the face: MakeHuman's brow number k laid on the skin."""
    P = paper(g, old); v = raw(g, len(YOUNG[g]) + (3 if g == 'male' else 2) if old else None); rel = f'proxies/eyebrows_eyebrow{k:03d}.pack'; pos, W, a = mh.fit(v, rel); pp = body.pose(g); pos = pp.apply((pos - pp.off) * pp.k, np.tile(np.eye(22)[BI['head']], (len(pos), 1)))
    if old: pos += _anchor(g, body.figure(g)) - _anchor(g, pp(v))
    im = np.asarray(Image.open(mh.SRC / 'textures' / f'eyebrows_eyebrow{k:03d}.png').convert('RGBA'), float)[..., 3] / 255; fv, ft = a['faceVerts'].reshape(-1, 4).astype(int), a['faceUVs'].reshape(-1, 4).astype(int); uv = a['uvs'].reshape(-1, 2); w = np.stack(np.meshgrid(np.linspace(0, 1, 34), np.linspace(0, 1, 34)), -1).reshape(-1, 2); B = np.stack([(1 - w[:, 0]) * (1 - w[:, 1]), w[:, 0] * (1 - w[:, 1]), w[:, 0] * w[:, 1], (1 - w[:, 0]) * w[:, 1]], 1)
    X = np.einsum('kj,fjc->fkc', B, pos[fv]).reshape(-1, 3); U = np.einsum('kj,fjc->fkc', B, uv[ft]).reshape(-1, 2); near = (np.abs(P.q[:, 1] - P.eye[1] - .02) < .04) & (P.q[:, 2] > .03); e_ = np.sort(np.stack([ft, np.roll(ft, -1, 1)], -1).reshape(-1, 2), 1); _, inv, cnt = np.unique(e_, axis=0, return_inverse=True, return_counts=True); lone = (cnt[inv.ravel()] == 1).reshape(-1, 4); near_ = lambda a: a > .97; border = np.stack([near_(1 - w[:, 1]), near_(w[:, 0]), near_(w[:, 1]), near_(1 - w[:, 0])], 0); edge = np.einsum('fe,ek->fk', lone.astype(float), border.astype(float)).ravel() > 0
    d, i = cKDTree(X).query(P.q[near], distance_upper_bound=.004); ok = np.isfinite(d); ok[ok] &= ~edge[i[ok]]; val = np.zeros(len(P.q)); s = np.zeros(near.sum()); u = U[i[ok]]; H, Wd = im.shape
    c = np.stack([u[:, 0] * Wd - .5, (1 - u[:, 1]) * H - .5], 1); c0 = np.floor(c).astype(int); f = c - c0; at = lambda dx, dy: im[np.clip(c0[:, 1] + dy, 0, H - 1), np.clip(c0[:, 0] + dx, 0, Wd - 1)]; s[ok] = at(0, 0) * (1 - f[:, 0]) * (1 - f[:, 1]) + at(1, 0) * f[:, 0] * (1 - f[:, 1]) + at(0, 1) * (1 - f[:, 0]) * f[:, 1] + at(1, 1) * f[:, 0] * f[:, 1]; val[near] = s; return val


BROWS = {'male': (12, 1, 9, 5), 'female': (8, 10, 1, 6)}


def paint_brows(g): P = paper(g); return P.image(np.stack([np.clip(_brow(g, False, k) * 1.25, 0, 1) for k in BROWS[g]], 1))


def paint_makeup(g='female'):
    """Four masks: liner with a small wing, shadow on the lids, blush, and light on cheekbones and nose."""
    P = paper(g); x, y, z = P.q.T; ax = np.abs(x); ex, ey, _ = P.eye; w = P.eyew; face = smooth(.02, .05, z); up = smooth(-.0015, .0005, y - ey - (ax - ex) * .06)
    liner = smooth(4.6, 3.4, P.lid) * up; t = (ax - ex - w * .86); wing = np.exp(-(((y - ey - .0006 - t * .55) / (.00115 * np.clip(1 - t / .0085, .05, 1))) ** 2)) * smooth(0, .001, t) * smooth(.0085, .006, t); shadow = smooth(9.5, 6.5, P.lid) * up * smooth(2.0, 4.0, P.lid)
    bl = np.exp(-((((ax - ex - .016) + (y - ey + .026) * -.7) / .017) ** 2 + ((y - ey + .027 - (ax - ex) * .35) / .010) ** 2)); hi = np.exp(-(((ax - ex - .020) / .012) ** 2 + ((y - ey + .013 - (ax - ex - .02) * .5) / .0055) ** 2)) + np.exp(-((ax / .0028) ** 2)) * smooth(P.nose[1] + .002, P.nose[1] + .008, y) * smooth(ey + .004, ey - .006, y) 
    return P.image(np.stack([np.clip(liner + wing, 0, 1) * face, shadow * face, bl * face, np.clip(hi, 0, 1) * face], 1))


def paint_beards(old=False):
    """Two layers of four masks each: moustache, goatee, chin strap, short full beard; full beard, stubble, moustache with beard, grey chin beard."""
    P = paper('male', False); x, y, z = P.q.T; ax = np.abs(x); ex, ey, _ = P.eye; my, ny, mw = P.mouth[1], P.nose[1], P.mw; q = P.q
    hair = lambda f, s: np.clip(.70 + .55 * noise(np.stack([x * 1.0, y * .55, z * .9], 1), f, s) + .45 * noise(q, f * 1.6, s + 3), 0, 1); st = hair(980, 21); fine = np.clip(.5 + 1.1 * noise(q, 1100, 25), 0, 1); off = smooth(7.6, 8.6, P.lip) * (P.lip < 99) + (P.lip >= 99)
    m_ = (np.abs(P.p[:, 0]) < .004) & (P.p[:, 2] > .085) & (P.p[:, 1] > my - .070); chin = P.p[m_, 1].min(); under = smooth(-.93, -.75, P.n[:, 1]) * smooth(.045, .062, z + .25 * ax)
    mo = smooth(.0, .0035, y - my - .0015) * smooth(ny - .0065, ny - .0095, y + ax * .10) * smooth(mw + .008, mw + .001, ax + (my + .012 - y) * .3) * (z > .06) * off
    side = smooth(mw - .001, mw + .003, ax) * smooth(mw + .012, mw + .007, ax) * smooth(my + .008, my, y) * smooth(chin - .01, chin, y) * (z > .06)
    ch = smooth(my - .022, my - .029, y - .55 * np.maximum(0, ax - .008)) * smooth(.036, .026, ax) * smooth(chin - .012, chin - .002, y) * under * off; soul = smooth(.0065, .0035, ax) * smooth(my - .0175, my - .0195, y) * smooth(my - .034, my - .026, y) * (z > .06) * off
    # the beard's upper edge runs from the ear to the corner of the mouth
    ear = P.p[(P.p[:, 0] > .07) & (P.p[:, 1] > ny) & (P.p[:, 1] < ey), 2].mean(); t = np.clip((z - ear) / (P.mouth[2] - .018 - ear), 0, 1); top_ = (ey - .010) * (1 - t) ** 1.6 + (my + .002) * (1 - (1 - t) ** 1.6); low = chin - .002 + (1 - t) ** 1.3 * .036; jaw = smooth(top_ + .002, top_ - .004, y) * smooth(low - .008, low + .002, y) * smooth(ear - .012, ear + .004, z) * off
    strap = jaw * smooth(low + .021, low + .014, y); full = np.clip(jaw + ch, 0, 1)
    a = np.stack([mo * .85 * st, np.clip(ch * .9 + mo * .7 + soul, 0, 1) * st, np.clip(strap * .95 + mo * .55 + ch * smooth(my - .024, my - .030, y), 0, 1) * st, np.clip(full * .85 + mo * .85 + side * .8 + soul, 0, 1) * np.clip(st + .1, 0, 1)], 1)
    b = np.stack([np.clip(full * 1.1 + mo + side + soul, 0, 1) * np.clip(st + .35, 0, 1), np.clip(full + mo + side, 0, 1) * fine * .55, np.clip(ch + side + mo + soul, 0, 1) * np.clip(st + .2, 0, 1), np.clip(ch * 1.0 + soul + mo * .5, 0, 1) * np.clip(st + .1, 0, 1)], 1); return P.image(a), P.image(b)
