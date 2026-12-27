"""The two fitting forms every garment is cut and draped on, and the builds everybody else is stretched to."""
import hashlib, json, os
from pathlib import Path
import numpy as np
import scipy.sparse as sp
from scipy.spatial import cKDTree
import mh
from mh import BI, BODY, BONES, QUADS, W22, align, joint, joints, smooth

CACHE = Path(os.environ.get('PEOPLE_CACHE', '/tmp/people-cache')); CACHE.mkdir(parents=True, exist_ok=True)
TALL = {'male': 1.76, 'female': 1.66}
FACE = {'mouth-corner-puller': .25, 'eyebrows-left-inner-up': .3, 'eyebrows-right-inner-up': .3}  # MakeHuman's neutral face reads as a scowl
FORM = {
    'male': dict(weight=.43, muscle=.56, height=.47, extra={'hip-scale-horiz-decr': .45, 'torso-vshape-incr': .25, 'buttocks-volume-decr': .3}),
    'female': dict(weight=.44, muscle=.45, height=.5, cup=.45, firm=.7, extra={'hip-scale-horiz-incr': .1}),
}
# The builds a person can be stretched towards, each from 0 to 1. Ordinary range on purpose.
AXES = {
    'male': dict(thin=dict(weight=.12, muscle=.40), heavy=dict(weight=.98, muscle=.50, extra={'stomach-pregnant-incr': .42, 'neck-double-incr': .4}), strong=dict(weight=.52, muscle=.95, extra={'torso-vshape-incr': .6})),
    'female': dict(thin=dict(weight=.14, muscle=.40, cup=.32), heavy=dict(weight=.98, muscle=.45, cup=.66, extra={'stomach-pregnant-incr': .25, 'neck-double-incr': .35}), curvy=dict(weight=.58, muscle=.46, cup=.66, extra={'hip-scale-horiz-incr': .55, 'buttocks-volume-incr': .8, 'hip-waist-up': .1})),
}
STAND = {'male': .112, 'female': .095}  # half the distance between the ankles
q_body = QUADS[(QUADS < BODY).all(1)]
TRI = mh.tris(q_body)
_e = mh.edges(TRI)
AVG = sp.coo_matrix((np.ones(2 * len(_e)), (np.r_[_e[:, 0], _e[:, 1]], np.r_[_e[:, 1], _e[:, 0]])), shape=(BODY, BODY)).tocsr()
AVG = sp.diags(1 / np.maximum(np.asarray(AVG.sum(1)).ravel(), 1)) @ AVG


def raw(gender, axis=None, amount=1.0):
    d = dict(FORM[gender]); d['extra'] = dict(d.get('extra', {}))
    if axis:
        a = AXES[gender][axis]
        for k, v in a.items():
            if k != 'extra': d[k] = d.get(k, .5) + (v - d.get(k, .5)) * amount
        for k, v in a.get('extra', {}).items(): d['extra'][k] = d['extra'].get(k, 0) + (v - d['extra'].get(k, 0)) * amount
        if axis != 'thin': d['extra'].pop('buttocks-volume-decr', None)
    d['extra'].update(FACE)
    return mh.relax_hands(mh.shape(gender, **d))


class Pose:
    """Moves MakeHuman's wide A-pose to a person standing at ease: arms 24 degrees out, feet under the hips. Clothes are draped and bound in this pose."""
    def __init__(s, gender):
        v = raw(gender); J = joints(v); lo = v[:BODY, 1].min(); s.k = TALL[gender] / (v[:BODY, 1].max() - lo); s.gender = gender
        s.off = np.array([J[0, 0], lo, joint(v, 'head____head')[2] * .5 + J[BI['thigh.L'], 2] * .5]); J = (J - s.off) * s.k; s.J0 = J
        P = np.tile(np.eye(4), (len(BONES), 1, 1)); J2 = J.copy()
        def turn(bones, R, about, to=None):
            M = np.eye(4); M[:3, :3] = R; M[:3, 3] = (about if to is None else to) - R @ about
            for b in bones: P[BI[b]] = M
            return M
        at = lambda M, p: M[:3, :3] @ p + M[:3, 3]
        for side, sx in (('L', 1), ('R', -1)):
            a, b, c = (J[BI[f'{n}.{side}']] for n in ('upperarm', 'forearm', 'hand')); o, f = np.radians(24), np.radians(14)
            M = turn([f'upperarm.{side}'], align(b - a, np.array([sx * np.sin(o), -np.cos(o), .02])), a); b2 = at(M, b); J2[BI[f'forearm.{side}']] = b2
            M = turn([f'forearm.{side}', f'hand.{side}'], align(c - b, np.array([sx * np.sin(f), -np.cos(f), .20])), b, b2); J2[BI[f'hand.{side}']] = at(M, c)
            h, k, an, t = (J[BI[f'{n}.{side}']] for n in ('thigh', 'shin', 'foot', 'toe')); foot = np.array([sx * STAND[gender], an[1], h[2] - .02])
            knee = np.array([sx * (abs(h[0]) * .35 + STAND[gender] * .65), k[1], h[2] + .012])
            M = turn([f'thigh.{side}'], align(k - h, knee - h), h); k2 = at(M, k); J2[BI[f'shin.{side}']] = k2
            M = turn([f'shin.{side}'], align(an - k, foot - k2), k, k2); f2 = at(M, an); J2[BI[f'foot.{side}']] = f2
            d = t - an; out = np.radians(9); R = align(np.array([d[0], 0, d[2]]), np.array([sx * np.sin(out), 0, np.cos(out)])); M = turn([f'foot.{side}', f'toe.{side}'], R, an, f2); J2[BI[f'toe.{side}']] = at(M, t)
        s.P, s.J = P, J2; s.drop = 0.0; q = s(v)[:BODY]; s.drop = q[:, 1].min(); s.J = J2 - [0, s.drop, 0]

    def apply(s, p, W):
        """Metres in MakeHuman's pose to metres in ours."""
        return np.einsum('nb,bij,nj->ni', W, s.P[:, :3], np.c_[p, np.ones(len(p))]) - [0, s.drop, 0]

    def __call__(s, v): return s.apply((v - s.off) * s.k, W22)


_pose = {}
def pose(g):
    if g not in _pose: _pose[g] = Pose(g)
    return _pose[g]


def figure(gender, axis=None, amount=1.0):
    """All MakeHuman vertices of one build, posed, in metres."""
    return pose(gender)(raw(gender, axis, amount))


def dress_form(p):
    """A tailor's dummy: the torso smoothed as if by underwear, so clothes hang from it plainly."""
    p = p[:BODY].copy(); W = W22[:BODY]; torso = W[:, [BI[b] for b in ('hips', 'spine1', 'spine2', 'spine3')]].sum(1)
    base = smooth(.35, .85, torso); y0, y1 = np.percentile(p[torso > .9, 1], [2, 98])
    front = p[:, 2] > np.median(p[torso > .9, 2]); chest = front & (torso > .8) & (p[:, 1] > y0 + .55 * (y1 - y0))
    k = base * .5
    for _ in range(18):  # Taubin's pair of steps: smooths without shrinking
        p += (AVG @ p - p) * k[:, None]; p -= (AVG @ p - p) * (k * 1.04)[:, None]
    # flatten the points of the chest and the navel completely
    apex = [i for sx in (1, -1) for i in [np.where(chest & (p[:, 0] * sx > .03))[0][np.argmax(p[chest & (p[:, 0] * sx > .03), 2])]]]
    mid = front & (np.abs(p[:, 0]) < .03) & (torso > .9)
    d = np.min([np.linalg.norm(p - p[i], axis=1) for i in apex], 0); w = np.maximum(smooth(.055, .02, d) * chest, smooth(.03, .0, np.abs(p[:, 0])) * mid)
    for _ in range(120): p += (AVG @ p - p) * (w * .7)[:, None]
    return p


class SDF:
    """Signed distance to a closed surface on a regular grid, negative inside."""
    def __init__(s, p, t, h=.007, pad=.05, key=''):
        f = CACHE / f'sdf-{hashlib.md5((key + repr((round(float(p.sum()), 5), len(t), h, pad))).encode()).hexdigest()[:12]}.npz'
        s.h, s.o = h, p.min(0) - pad
        if f.exists(): s.d = np.load(f)['d']; return
        n = np.ceil((p.max(0) + pad - s.o) / h).astype(int) + 1; N = mh.normals(p, t); Q, M = [], []
        area = .5 * np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1); cnt = np.clip((area / (.0035 ** 2)).astype(int), 1, 60); rng = np.random.default_rng(0)
        r = np.repeat(np.arange(len(t)), cnt); b = rng.dirichlet((1, 1, 1), len(r)); Q = np.einsum('nk,nkj->nj', b, p[t[r]]); M = np.einsum('nk,nkj->nj', b, N[t[r]]); Q = np.r_[Q, p]; M = np.r_[M, N]
        tree = cKDTree(Q); g = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3) * h + s.o
        dist, i = tree.query(g, k=1, workers=-1, distance_upper_bound=.075); d = np.full(len(g), .075); ok = np.isfinite(dist)
        sign = np.where(((g[ok] - Q[i[ok]]) * M[i[ok]]).sum(1) >= 0, 1, -1); d[ok] = dist[ok] * sign
        # deep inside, beyond the reach of the query
        import scipy.ndimage as nd
        D = d.reshape(n); far = ~ok.reshape(n); lab, k = nd.label(far); outside = lab[0, 0, 0]
        if k > 1: D[(lab > 0) & (lab != outside)] = -.075
        s.d = D.astype(np.float32); np.savez_compressed(f, d=s.d)


_sdf = {}
def collider(gender):
    if gender not in _sdf: p = dress_form(figure(gender)); _sdf[gender] = (SDF(p, TRI, key=gender), p)
    return _sdf[gender]
