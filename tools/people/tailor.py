"""Patterns: tops, dresses, trousers and skirts from a few measurements. Everything in metres, for the fitting forms in body.py."""
import numpy as np
import body, drape
from mh import BI, smooth
from pattern import Cut, Piece, bezier, length, line, locate, mirror, resample, threads, through

FABRIC = {  # shear, bend, thickness off the skin, how much it drags in the air
    'jersey': dict(shear=.22, bend=.05, thick=.004, drag=2.5),
    'cotton': dict(shear=.30, bend=.12, thick=.005, drag=2.0),
    'stiff': dict(shear=.40, bend=.30, thick=.006, drag=2.0),
    'denim': dict(shear=.40, bend=.40, thick=.007, drag=1.5),
    'suit': dict(shear=.35, bend=.28, thick=.006, drag=2.0),
    'silk': dict(shear=.15, bend=.02, thick=.004, drag=3.0),
    'knit': dict(shear=.20, bend=.16, thick=.007, drag=2.5),
}


def landmarks(g):
    J = body.pose(g).J; at = lambda b: J[BI[b]]; form = body.collider(g)[1]
    import mh
    s = form[(np.abs(form[:, 0] - .075) < .012) & (mh.W22[:mh.BODY, BI['head']] < .05) & (np.abs(form[:, 2] - at('neck')[2]) < .06)]
    return dict(J=J, at=at, hps=np.array([.075, s[:, 1].max(), at('neck')[2]]), form=form)


_rings = {}
def rings(g):
    """Every centimetre of height: girth, half width, and front/back depth of the form without its arms."""
    if g not in _rings:
        import mh, shapely
        p = body.collider(g)[1]; W = mh.W22[:mh.BODY]; core = W[:, [BI[b] for b in ('hips', 'spine1', 'spine2', 'spine3', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R')]].sum(1) > .55; e = mh.edges(body.TRI); e = e[core[e].all(1)]; a, b = p[e[:, 0]], p[e[:, 1]]; ys = np.arange(.05, 1.36 if g == 'male' else 1.27, .01); out = []
        for y in ys: m = (a[:, 1] - y) * (b[:, 1] - y) < 0; t = ((y - a[m, 1]) / (b[m, 1] - a[m, 1]))[:, None]; s = a[m] * (1 - t) + b[m] * t; h = shapely.MultiPoint(s[:, [0, 2]]).convex_hull; out.append((h.length, np.abs(s[:, 0]).max(), s[:, 2].min(), s[:, 2].max()))
        _rings[g] = (ys, np.array(out))
    return _rings[g]


def around(g, y, half, th, side, ease=1.03):
    """Starting place on an ellipse round the form at height y. `half`: laid-flat half width there; th: -pi/2..pi/2 across the piece; side: 1 front, -1 back."""
    ys, R = rings(g); L, a, z0, z1 = (np.interp(y, ys, R[:, k]) for k in range(4)); k = np.maximum(4 * half / L, ease); return np.stack([a * k * np.sin(th), np.asarray(y, float), (z0 + z1) / 2 + side * (z1 - z0) / 2 * k * np.cos(th)], 1)


def girth(g, y): ys, R = rings(g); return float(np.interp(y, ys, R[:, 0]))


# ------------------------------------------------------------------ tops, shirts, kaftans, dresses
def top(g, chest=.52, length_=.70, hem=None, shoulder=.46, neck=.085, drop=.09, back=.02, slope=.045, arm=.24, sleeve=.22, bicep=.20, cuff=None, side=(), lift=.045, vneck=False, open_front=False, flat=False, split=False):
    """`split`: the neckline of the back in two halves, for a hood. `flat`: hang front and back as flat cloths before sewing, for robes wider than the shoulders. `chest`, `hem`, `shoulder`: laid-flat widths. `arm`: armhole depth below the neck point. `sleeve`: length from the shoulder seam (0 for none), `bicep`/`cuff`: laid-flat widths.
    `side`: extra (depth, laid-flat width) points down the side seam. `open_front`: cut the front in two down the middle."""
    w, sh, wh = chest / 2, shoulder / 2, (hem or chest) / 2; M = landmarks(g); y0 = M['hps'][1] + lift; chest_y = y0 - arm - .01
    down = [(w, -arm)] + [(b / 2, -a) for a, b in side] + [(wh, -length_)]
    sideL = through(*down[::-1], tension=1) if len(down) > 2 else line(*down[::-1])
    armL = bezier((w, -arm), (w - .55 * (w - sh) - .004, -arm + .004), (sh - .012, -arm * .62), (sh, -slope))
    def body_piece(name, fd, zs):
        nk = (line((neck, 0), (0, -fd), (-neck, 0)) if vneck and name == 'front' else np.r_[bezier((neck, 0), (neck * .98, -fd * .62), (neck * .62, -fd), (0, -fd)), bezier((0, -fd), (-neck * .62, -fd), (-neck * .98, -fd * .62), (-neck, 0))[1:]])
        L, R = ('L', 'R') if name == 'front' else ('R', 'L'); flip = lambda c: (c * [-1, 1])[::-1]
        wide = lambda y: np.interp(-y, [0, arm] + [d for d, _ in side] + [length_], [w, w] + [q / 2 for _, q in side] + [wh])
        def place(p):
            if flat: return np.stack([zs * p[:, 0], y0 + p[:, 1] + .03, M['hps'][2] + zs * (.17 - .13 * smooth(-.16, .0, p[:, 1]))], 1)
            half = wide(p[:, 1]); q = around(g, np.minimum(y0 + p[:, 1], chest_y), half, zs * p[:, 0] / half * np.pi / 2, zs, 1.06); q[:, 1] = y0 + p[:, 1]; return q
        E = [('hem', line((-wh, -length_), (wh, -length_))), ('side' + L, sideL), ('arm' + L, armL), ('shoulder' + L, line((sh, -slope), (neck, 0))), ('neck', nk), ('shoulder' + R, line((-neck, 0), (-sh, -slope))), ('arm' + R, flip(armL)), ('side' + R, flip(sideL))]
        if name == 'back' and split: m = len(nk) // 2; E[4:5] = [('neckR', nk[:m + 1]), ('neckL', nk[m:])]
        if name == 'front' and open_front:
            half = [('hemL', line((0, -length_), (wh, -length_))), E[1], E[2], E[3], ('neckL', nk[:len(nk) // 2 + 1]), ('frontL', line((0, -fd), (0, -length_)))]
            return [Piece('frontL', half, place, 'torso'), Piece('frontR', mirror(half), place, 'torso')]
        return [Piece(name, E, place, 'torso')]
    P = body_piece('front', drop, 1) + body_piece('back', back, -1); fl, fr = ('frontL', 'frontR') if open_front else ('front', 'front')
    S = [((fl, 'shoulderL'), ('back', 'shoulderL')), ((fr, 'shoulderR'), ('back', 'shoulderR')), ((fl, 'sideL'), ('back', 'sideL')), ((fr, 'sideR'), ('back', 'sideR'))]
    if sleeve:
        cw, hw, La = bicep, (cuff or bicep), length(armL)
        def cap(k): return bezier((cw, -k), (cw * .62, -k), (cw * .42, 0), (0, 0))
        lo, hi = 0.0, .22
        for _ in range(30): mid = (lo + hi) / 2; lo, hi = (mid, hi) if length(cap(mid)) < La * 1.01 else (lo, mid)
        k = lo; edges = [('cuff', line((-hw, -sleeve - 0), (hw, -sleeve))), ('under1', line((hw, -sleeve), (cw, -k))), ('cap1', cap(k)), ('cap2', (cap(k) * [-1, 1])[::-1]), ('under2', line((-cw, -k), (-hw, -sleeve)))]
        assert sleeve > k, ('sleeve shorter than its cap', k)
        for s, sx in (('L', 1), ('R', -1)):
            A, B, C = M['at'](f'upperarm.{s}'), M['at'](f'forearm.{s}'), M['at'](f'hand.{s}'); s0 = max(-.03, sh - abs(A[0]) - .02)
            def place(p, A=A, B=B, C=C, sx=sx, s0=s0):
                t = -p[:, 1] + s0; ab = np.linalg.norm(B - A); d1, d2 = (B - A) / ab, (C - B) / np.linalg.norm(C - B); m = smooth(ab - .06, ab + .06, t)[:, None]; d = d1 * (1 - m) + d2 * m; d /= np.linalg.norm(d, axis=1, keepdims=True)
                c = np.where((t < ab)[:, None], A + d1 * t[:, None], B + d2 * (t - ab)[:, None]); u = np.tile([float(sx), 0, 0], (len(p), 1)); u -= d * (u * d).sum(1, keepdims=True); u /= np.linalg.norm(u, axis=1, keepdims=True); tt = np.cross(-d, u)
                half = np.interp(-p[:, 1], [k, sleeve], [cw, hw]); r = np.maximum(half / np.pi, .058); f = p[:, 0] / half * np.pi * .98; ease = (r - .054) * smooth(.02, .10, t); back = -tt * np.sign((tt * [0, 0, 1]).sum(1, keepdims=True)); c = c + ease[:, None] * (-.62 * u + .55 * back); return c + r[:, None] * (np.cos(f)[:, None] * u + np.sin(f)[:, None] * tt)
            P.append(Piece('sleeve' + s, edges, place, 'arm.' + s)); a, b = ('cap2', 'cap1') if s == 'L' else ('cap1', 'cap2')
            S += [((fl if s == 'L' else fr, 'arm' + s), ('sleeve' + s, a)), (('back', 'arm' + s), ('sleeve' + s, b)), (('sleeve' + s, 'under1'), ('sleeve' + s, 'under2'))]
    return P, S


# ------------------------------------------------------------------ trousers
def trousers(g, waist=.86, waist_at=None, hip=1.10, rise=.27, back_rise=.035, thigh=.70, knee=.56, hem=.54, inseam=.78, ext=(.045, .10), band=1.0):
    """Girths all round (one leg for thigh, knee, hem). `rise`: waist to crotch in front. `ext`: how far the crotch reaches under the body, front and back. `band`: the share of its width the waist is gathered to."""
    M = landmarks(g); yw = M['at']('thigh.L')[1] + .09 if waist_at is None else waist_at; L = rise + inseam
    P = []
    for name, sg, e, extra in (('front', 1, ext[0], 0.0), ('back', -1, ext[1], back_rise)):
        w, hp, th, kn, he = waist / 4, hip / 4 + (-.005 if sg > 0 else .005), thigh / 2 + (-.02 if sg > 0 else .02), knee / 2 + (-.01 if sg > 0 else .01), hem / 2 + (-.01 if sg > 0 else .01)
        mid = (th - e) / 2 - e * 0 - e / 2  # the crease line
        out = through((mid + he / 2, -L), (mid + kn / 2, -rise - inseam * .47), (mid + th / 2 + .002, -rise - .05), (hp, -rise * .72), (w + .0, 0), tension=1)
        cen = bezier((0.0 + (extra * .18), extra), (extra * .06, -rise * .45), (0, -rise * .78), (-e * .25, -rise * .97), (-e, -rise)) if sg < 0 else bezier((0, 0), (0, -rise * .5), (0, -rise * .82), (-e * .15, -rise), (-e, -rise))
        ins = through((-e, -rise), (mid - th / 2 + .012, -rise - .06), (mid - kn / 2, -rise - inseam * .47), (mid - he / 2, -L), tension=1)
        E = [('hemL', line((mid - he / 2, -L), (mid + he / 2, -L))), ('outL', out), ('waistL', line((w, 0), cen[0])), ('crotchL', cen), ('inL', ins)]
        xs = lambda y, out=out, ins=ins, cen=cen: (np.interp(-y, -np.r_[cen, ins[1:]][:, 1], np.r_[cen, ins[1:]][:, 0]), np.interp(y, out[:, 1], out[:, 0]))
        for s, sx in (('L', 1), ('R', -1)):
            H, K, F = M['at'](f'thigh.{s}'), M['at'](f'shin.{s}'), M['at'](f'foot.{s}')
            def place(p, H=H, K=K, F=F, sx=sx, sg=sg, xs=xs):
                x = p[:, 0] * sx * sg; y = p[:, 1]; Y = yw + y; a, b = xs(np.minimum(y, -.0)); c = np.stack([np.interp(-Y, [-H[1], -K[1], -F[1]], [abs(q[0]), abs(r[0]), abs(z[0])]) for q, r, z in [(H, K, F)]], 0)[0]; z = np.interp(-Y, [-H[1], -K[1], -F[1]], [H[2], K[2] + .005, F[2] + .03])
                f = (x - (a + b) / 2) / np.maximum((b - a) / 2, 1e-3) * np.pi / 2; r = np.maximum((b - a) / np.pi, .07); low = np.stack([c + r * np.sin(f), z + sg * r * np.cos(f)], 1)
                hi = around(g, Y, np.maximum(b, 1e-3) * (1 - (1 - band) * smooth(-.24, 0, y)), x / np.maximum(b, 1e-3) * np.pi / 2, sg, 1.05)[:, [0, 2]]
                t = smooth(-rise * 1.02, -rise * .55, y)[:, None]; q = low * (1 - t) + hi * t; return np.stack([sx * q[:, 0], Y, q[:, 1]], 1)
            ed = E if (sx * sg) > 0 else mirror(E)
            if sg < 0: ed = [(n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]], c) for n, c in ed]  # seen from behind, left is right
            P.append(Piece(name + s, ed, place, 'leg.' + s))
    S = []
    for s in 'LR':
        S += [((f'front{s}', f'out{s}'), (f'back{s}', f'out{s}')), ((f'front{s}', f'in{s}'), (f'back{s}', f'in{s}'))]
    S += [(('frontL', 'crotchL'), ('frontR', 'crotchR')), (('backL', 'crotchL'), ('backR', 'crotchR'))]
    return P, S, yw


def _hang(c, x, g, F, frames, sub, sewing, over, hold, cling, scale, cell, mu, floor, thin, pins=None, push=0.0):
    n = len(c.uv); ei, ej, rest, stiff = threads(c, F['shear'], F['bend'], scale=scale(c) if scale else None); sdf, _ = body.collider(g); v = np.zeros_like(x); hd, hy, cl, less = np.zeros(n), np.zeros(n), np.zeros(n), np.ones(n)
    def where(what):  # (piece, edge) or (piece, rule on pattern x, y)
        p, e = what; return c.edge[p, e] if isinstance(e, str) else np.where(c.pick(p, e))[0]
    for what, s, y in hold: i = where(what); hd[i] = s; hy[i] = y if np.isscalar(y) else y(c.uv[i])
    for what, s in cling: cl[where(what)] = s
    for what, k in thin: less[where(what)] = k
    pn = np.zeros(n, bool)
    if pins: i, X = pins(c); pn[i] = True; x[i] = X
    home = x.copy()
    pu = np.zeros(n)
    body_only = ~np.isin(c.piece, [k for k, p in enumerate(c.names) if p.startswith('sleeve')])  # room for a waistband under the body of a top, not at the elbows
    if np.isscalar(push): push = [(p, push) for p in c.names]
    for p, k in push: pu[c.pick(p)] = k
    close = np.linalg.norm(x[c.si] - x[c.sj], axis=1); D = sdf.d.astype(np.float64); step = 10
    for f in range(0, frames, step):
        th = F['thick'] * less + sum((e * mh_smooth(lo - .03, lo, x[:, 1]) * (1 - mh_smooth(hi, hi + .03, x[:, 1])) * (body_only if hi < 1.2 else 1) for lo, hi, e in over), np.zeros(n))
        drape.run(x, v, ei, ej, rest, stiff, c.si, c.sj, close, float(sewing[0]), float(sewing[1]), D, sdf.o, sdf.h, th, mu, hd, hy, cl, pn, home, floor, step, sub, 1 / 60, 9.81, F['drag'], f, cell, c.tri, pu)
        if not np.isfinite(x).all(): raise RuntimeError(f'cloth blew up at frame {f}')
    return x


mh_smooth = smooth


def yoke(g, wide=.13, front=.22, back=.08, gap=.014):
    """Pins that lay the part round the neck flat on the shoulders and chest, so that wide robes and open jackets hang from there."""
    hp = landmarks(g)['hps']
    def pins(c):
        I, X = [], []
        for p, sg, low in (('front', 1, front), ('frontL', 1, front), ('frontR', 1, front), ('back', -1, back)):
            if p not in c.names: continue
            i = np.where(c.pick(p, lambda x, y: (np.abs(x) < wide) & (y > -low)))[0]; u = c.uv[i]; q = np.stack([sg * u[:, 0], hp[1] + .025 + u[:, 1], np.full(len(i), hp[2] + sg * .30)], 1); go = np.ones(len(i), bool)
            for _ in range(75): d, _n = field(g, q); go &= (d > gap) & ((q[:, 2] - hp[2]) * sg > 0); q[go, 2] -= sg * .004
            for _ in range(40): d, _n = field(g, q); q[d > gap, 1] -= .002  # over the shoulder: down onto it
            I.append(i); X.append(q)
        return np.concatenate(I), np.concatenate(X)
    return pins


def sway(g, amount=.14, lift=.045):
    """Take length out of the small of the back, as a tailor does, so a fitted top does not pile up there."""
    y0 = (1.07 if g == 'female' else 1.10) - landmarks(g)['hps'][1] - lift
    def scale(c): s = np.ones((len(c.uv), 2)); m = c.pick('back'); x, y = c.uv[m].T; s[m, 1] = 1 - amount * np.exp(-((y - y0) / .085) ** 2) * np.clip(1 - (x / .20) ** 2, 0, 1); return s
    return scale


def sew(g, P, S, fabric='cotton', h=.009, frames=(150, 60), sub=(16, 26), over=(), hold=(), cling=(), thin=(), scale=None, sewing=(5, 50), mu=.14, floor=-.03, pins=None, push=1.5, **k):
    """Cut, sew and hang: first quickly in coarse cloth, then in fine cloth. `over`: ((low, high, extra), …) keeps the cloth further out there, for what is worn beneath."""
    F = dict(FABRIC[fabric]); F.update(k); a = Cut(P, S, .02); x = _hang(a, a.x.astype(float).copy(), g, dict(F, bend=F['bend'] * .5), frames[0], sub[0], sewing, over, hold, cling, scale, 0.0, mu, floor, thin, pins, push)
    c = Cut(P, S, h); t, b = locate(a.uv, a.tri, a.piece, c.uv, c.piece); x = np.einsum('nk,nkj->nj', b, x[a.tri[t]]); x = _hang(c, x, g, F, frames[1], sub[1], (-10, -5), over, hold, cling, scale, h * .85, mu, floor, thin, pins, push); c.fabric = fabric; c.gap = np.linalg.norm(x[c.si] - x[c.sj], axis=1)
    n = c.weld.max() + 1; m = np.zeros((n, 3)); np.add.at(m, c.weld, x); m /= np.bincount(c.weld)[:, None]; c.x = m[c.weld]; return c


def skirt(g, waist, waist_at, hip, hem, length_, hip_at=.19, gather=1.0, hemline=0.0):
    """Girths all round. `gather`: how much wider the cloth is cut than the waistband it is gathered into. `hemline`: how much longer the back is."""
    P = []; w, hp, h = waist / 4 * gather, max(hip / 4, waist / 4 * gather), hem / 4; up = length_ - np.sqrt(max(.01, length_ ** 2 - (h - w) ** 2)); pts = [(h, -length_ + up), (hp, -hip_at), (w, 0)] if length_ > hip_at + .05 else [(h, -length_ + up), (w, 0)]; out = through(*pts, tension=1) if len(pts) > 2 else line(*pts)
    for name, sg in (('front', 1), ('back', -1)):
        L, R = ('L', 'R') if sg > 0 else ('R', 'L'); extra = 0 if sg > 0 else hemline
        def place(p, sg=sg):
            half = np.interp(p[:, 1], out[:, 1], out[:, 0]); half = np.maximum(half, 1e-3) * (1 / gather + (1 - 1 / gather) * smooth(0, -.28, p[:, 1])); return around(g, waist_at + p[:, 1], half, sg * p[:, 0] / np.interp(p[:, 1], out[:, 1], out[:, 0]).clip(1e-3) * np.pi / 2, sg, 1.04)
        P.append(Piece('skirt_' + name, [('hem', bezier((-h, -length_ + up), (-h * .45, -length_ - extra - up * .15), (h * .45, -length_ - extra - up * .15), (h, -length_ + up))), ('side' + L, out), ('waist', line((w, 0), (-w, 0))), ('side' + R, (out * [-1, 1])[::-1])], place, 'skirt'))
    return P, [(('skirt_front', 'sideL'), ('skirt_back', 'sideL')), (('skirt_front', 'sideR'), ('skirt_back', 'sideR'))]


def gathers(pieces, depth, k, soft=.02):
    """Shrink the cloth across a band to the share k: elastic, or cloth gathered into a waistband. The band is the top `depth` of a piece, or its bottom when depth is negative (then `pieces` give the height of the lower edge)."""
    def scale(c):
        s = np.ones((len(c.uv), 2))
        for p, y0 in pieces: m = c.pick(p); y = c.uv[m, 1] - y0; s[m, 0] = 1 - (1 - k) * (smooth(-depth - soft, -depth, y) if depth > 0 else 1 - smooth(-depth, -depth + soft, y))
        return s
    return scale


def both(*fs): return lambda c: np.prod([f(c) for f in fs], axis=0)


def chain(c, edges):
    """Vertex numbers through several edges in a row, each turned round when needed so that ends meet."""
    q = [np.asarray(c.edge[e]) for e in edges]
    if len(q) > 1 and min(np.linalg.norm(c.x[q[0][0]] - c.x[q[1][k]]) for k in (0, -1)) < min(np.linalg.norm(c.x[q[0][-1]] - c.x[q[1][k]]) for k in (0, -1)): q[0] = q[0][::-1]
    out = list(q[0])
    for e in q[1:]:
        if np.linalg.norm(c.x[out[-1]] - c.x[e[0]]) > np.linalg.norm(c.x[out[-1]] - c.x[e[-1]]): e = e[::-1]
        out += list(e[1:])
    return np.array(out)


def round_neck(c):
    """The whole neckline of a top with a closed front, from the middle of the front over the left shoulder and back again."""
    f = c.edge['front', 'neck']; f = f[np.argsort(-c.uv[f, 0])]; m = len(f) // 2; b = np.asarray(c.edge['back', 'neck']); b = b if np.linalg.norm(c.x[f[0]] - c.x[b[0]]) < np.linalg.norm(c.x[f[0]] - c.x[b[-1]]) else b[::-1]; return np.r_[f[:m + 1][::-1], b, f[m:][::-1]]


def spaced(P, n, closed=False):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u = np.linspace(0, s[-1], n); return np.stack([np.interp(u, s, P[:, k]) for k in range(3)], 1), s[-1]


def field(g, X): sdf, _ = body.collider(g); return drape.fields(sdf.d.astype(np.float64), sdf.o, sdf.h, X.reshape(-1, 3).astype(float))


def outside(g, X, gap, onto=False):
    """Push points out of the form until they are `gap` metres off it (`onto`: also draw them in to that distance)."""
    X = X.copy(); s = X.shape; X = X.reshape(-1, 3)
    for _ in range(4): d, n = field(g, X); X += n * ((gap - d) if onto else np.maximum(0, gap - d))[:, None] * (np.abs(d) < .9)[:, None]
    return X.reshape(s)


def collar(s, g, ids, stand=.028, fall=(.043, .070), spread=28.0, n=61, gap=.006, turn=True, lean=.004, m=11, shape=None, puff=0.0):
    """A shirt collar on the neckline `ids` (from the left front round the back to the right front): a stand, and a fall folded over it that lies on the shoulders."""
    J = body.pose(g).J; P, L = spaced(s.x[ids], n); nk, hd = J[BI['neck']], J[BI['head']]; up = (hd - nk) / np.linalg.norm(hd - nk) * .75 + np.array([0, .25, 0]); t = np.linspace(-1, 1, n); f = np.abs(t); c0 = nk + up * ((P - nk) @ up)[:, None]; inn = c0 - P; inn -= up * (inn @ up)[:, None]; inn /= np.linalg.norm(inn, axis=1, keepdims=True) + 1e-9; soft = lambda q, k: [q := np.r_[q[:1], (q[:-2] + 2 * q[1:-1] + q[2:]) / 4, q[-1:]] for _ in range(k)][-1]
    hs = stand * (1 - .22 * f ** 3); S = np.stack([P + up * (hs * k / 3)[:, None] + inn * (lean * k / 3) for k in range(4)], 1); S = outside(g, S, gap - .002); u = np.linspace(0, L, n); s.grid('stand', S, u[:, None] * np.ones(4), np.stack([hs * k / 3 for k in range(4)], 1))
    if not turn: return s
    w = fall[0] + (fall[1] - fall[0]) * f ** 2.5 if shape is None else shape(f); T = S[:, -1]; out = -inn; away = np.zeros((n, 3)); away[:, 0] = -np.sign(t) * np.sign(P[n // 4, 0]); phi = np.radians(spread) * f ** 5
    # over the fold, down to the seam, then along the shoulders and chest for the rest of the width
    G0 = outside(g, P + out * .010, gap + .010); drop_ = np.linalg.norm(G0 - T, axis=1); X = np.zeros((n, m, 3)); X[:, 0] = T; k = np.linspace(0, 1, m); D = G0 - T; D /= np.linalg.norm(D, axis=1, keepdims=True); q = T + out * .005; along = np.zeros(n); step = w / (m - 1) / 4; aim = out * .75 - up * .66; aim = aim * np.cos(phi)[:, None] + away * np.sin(phi)[:, None]
    for j in range(1, m):
        for _ in range(4):
            along += step; bent = smooth(drop_ * .8, drop_ * 1.1, along)[:, None]; _, N = field(g, q); lie = aim - N * (aim * N).sum(1, keepdims=True); lie /= np.linalg.norm(lie, axis=1, keepdims=True) + 1e-9; way = D * (1 - bent) + lie * bent; way /= np.linalg.norm(way, axis=1, keepdims=True); q = q + way * step[:, None]; q = outside(g, q, gap + .009) * (1 - bent) + outside(g, q, gap + .0095, True) * bent
        X[:, j] = q
    for j in range(1, m): X[:, j] = soft(X[:, j], 3)
    if puff: X += out[:, None] * (puff * np.minimum(1, w / .12) * (1 - f ** 3))[:, None, None] * np.sin(np.pi * k ** .75)[None, :, None] ** .8
    s.grid('fall', X, u[:, None] * np.ones(m), -w[:, None] * k, flip=True); s.edge['fall', 'fold'] = s.edge['fall', 'low']; e = np.where(s.piece == len(s.names) - 1)[0].reshape(n, m); s.edge['fall', 'low'], s.edge['fall', 'endL'], s.edge['fall', 'endR'] = e[:, -1], e[0], e[-1]; return s


def hood_pieces(g, deep=.235, high=.36, ahead=.02):
    """A hood worn up: two sides sewn over the crown, to go on a neckline cut in halves (`open_front`, `split`)."""
    hd = landmarks(g)['at']('head'); y0 = landmarks(g)['hps'][1] + .02; z0 = hd[2] + .085; back = through((deep * .84, .015), (deep, high * .42), (deep * .80, high * .86), (deep * .42, high), (-ahead, high * .97), tension=.5)
    E = [('neckF', line((0, 0), (deep * .42, -.004))), ('neckB', line((deep * .42, -.004), (deep * .84, .015))), ('crown', back), ('face', line((-ahead, high * .97), (-ahead * .3, high * .45), (0, 0)))]
    P = [Piece('hood' + s, E if sx > 0 else mirror(E), (lambda p, sx=sx: np.stack([np.full(len(p), sx * .105), y0 + p[:, 1], z0 - np.abs(p[:, 0]) * np.sign(p[:, 0] * sx)], 1)), 'head') for s, sx in (('L', 1), ('R', -1))]
    return P, [(('hoodL', 'crown'), ('hoodR', 'crown'))] + [q for s in 'LR' for q in ((('hood' + s, 'neckF'), ('front' + s, 'neck' + s)), (('hood' + s, 'neckB'), ('back', 'neck' + s)))]


def face_edge(g, n, half=(.069, .070), up=.090, down=.095, gap=.005):
    """Points on the head round the face, from the middle of the forehead down the left side to under the chin."""
    M = landmarks(g); top = M['form'][:, 1].max(); c = top - .135; t = np.linspace(0, np.pi, n); X = np.stack([np.interp(t, [0, np.pi], half) * np.sin(t), c + np.where(t < np.pi / 2, up, down) * np.cos(t), np.full(n, .35)], 1); go = np.ones(n, bool)
    for _ in range(150): d, _n = field(g, X); go &= (d > gap) & (X[:, 2] > M['at']('head')[2] - .02); X[go, 2] -= .0025
    z = np.interp(t, np.linspace(0, np.pi, 9), [X[0, 2], X[0, 2] - .002, X[0, 2] - .012, X[0, 2] - .034, X[0, 2] - .056, X[0, 2] - .068, X[0, 2] - .064, X[0, 2] - .050, X[-1, 2]]); X[:, 2] = np.where(t > 1.2, np.maximum(z, .4 * z + .6 * X[:, 2]), X[:, 2])
    for _ in range(12): X[1:-1, 2] = (X[:-2, 2] + 2 * X[1:-1, 2] + X[2:, 2]) / 4
    return outside(g, X, gap)


def belt(s, g, ids, width=.036, gap=.004, below=.002, n=72):
    """A leather belt round the top of trousers or a skirt (`ids`: its waist edge, all round)."""
    P, L = spaced(s.x[np.r_[ids, ids[0]]], n + 1); c = P.mean(0); out = P - c; out[:, 1] = 0; out /= np.linalg.norm(out, axis=1, keepdims=True); rows = np.array([0.0, .001, width - .001, width]); off = np.array([0.0, gap, gap, 0.0]); X = P[:, None] + out[:, None] * off[None, :, None] - np.array([0, 1.0, 0]) * (rows + below)[None, :, None]
    s.grid('belt', X[:, ::-1], np.linspace(0, L, n + 1)[:, None] * np.ones(4), -rows[::-1][None] * np.ones((n + 1, 1)), closed=True); return s
