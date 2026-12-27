"""What the campus wears. Every garment is cut, sewn and hung on the man's or the woman's fitting form; see docs/reference/how-students-dress.md for where each one was seen."""
import numpy as np
from bake import Shell
from pattern import Piece, bezier, line, mirror, through
from tailor import around, belt, both, chain, collar, gathers, girth, face_edge, field, hood_pieces, landmarks, outside, rings, round_neck, sew, skirt, spaced, sway, top, trousers, yoke

ALL = {}


def make(slot, sexes='mf', **meta):
    def deco(f):
        for g in sexes: ALL[f"{g}_{f.__name__}"] = (f, dict(slot=slot, sex={'m': 'male', 'f': 'female'}[g], **meta))
        return f
    return deco


pick = lambda g, m, f: m if g == 'male' else f
SIDES = ('front', 'back')


# ------------------------------------------------------------------ what gets drawn on the cloth
def seams(C, S, shade=.86, depth=.0006, but=()):
    for a, b in S:
        for p, e in {a, b}:
            if (p, e) not in but: C.groove(C.near(p, e, .03)[0], 0, .0016, depth, shade)


def hem(C, edges, width=.020, twin=True, b=0.0):
    for p, e in edges: d, a = C.near(p, e, .06); C.band(d, width, .0005); C.stitch(d, a, width, b=b); twin and C.stitch(d, a, width + .0035, b=b)


def crew(C, edges, width=.022):
    for p, e in edges: d, a = C.near(p, e, .06); C.rib(d, a, width)


def cuffs(C, names, width=.055):
    for p in names: d, a = C.near(p, 'cuff', .1); C.rib(d, a, width)


def placket(C, edges, length_, y0, buttons=7, width=.016, b=1.0, r=.0052, first=.012):
    """The buttoned strip down a closed front. `edges`: the two halves' centre edges."""
    for p, e in edges: d, a = C.near(p, e, .06); C.band(d, width, .0007); C.stitch(d, a, width - .003, b=0)
    p, e = edges[0]; x = C.g.uv[C.g.edge[p, e]][:, 0].mean(); s = 1 if C.g.uv[C.g.piece == C.g.names.index(p), 0].mean() > 0 else -1
    for k in range(buttons): C.button(p, (x + s * r * 1.15, y0 - first - (length_ - first - .02) * k / max(1, buttons - 1)), r, b)


def chest_pocket(C, piece, cx, top_y, w=.105, h=.125, **k): x0, x1 = cx - w / 2, cx + w / 2; C.shape(piece, [(x0, top_y), (x0, top_y - h * .82), (cx, top_y - h), (x1, top_y - h * .82), (x1, top_y)], .0009, stitch=.003, open_top=4, **k)


def collar_lines(C):
    if 'fall' in C.g.names:
        for e in ('low', 'endL', 'endR'): d, a = C.near('fall', e, .03); C.stitch(d, a, .005, b=0); C.band(d, .005, -.0002)
    if 'stand' in C.g.names: C.shade[C.at('stand')] *= .92


# ------------------------------------------------------------------ tops for both
UNDER = {'male': ((.0, 1.05, .012),), 'female': ((.0, 1.02, .011),)}  # room for the waistband under a top worn out
WAIST = {'male': 1.045, 'female': 1.035}  # where tucked tops are held


def loose(g, fabric, over=(), sway_=0, **k):
    P, S = top(g, **k); return P, S, sew(g, P, S, fabric, over=UNDER[g] + tuple(over), scale=sway(g, sway_) if sway_ else None)


def tee(g, crewneck=.022, sleeve_hem=.020, fabric='jersey', **k):
    P, S, c = loose(g, fabric, **k); s = Shell(c)
    def draw(C):
        crew(C, [(p, 'neck') for p in SIDES], crewneck); hem(C, [(p, 'hem') for p in SIDES]); k.get('sleeve', 1) and hem(C, [(p, 'cuff') for p in ('sleeveL', 'sleeveR')], sleeve_hem); seams(C, S)
        if not k.get('sleeve', 1): [crew(C, [(p, 'arm' + q)], .016) for p in SIDES for q in 'LR']
    return s, draw, dict(print=('front', 0, -k['drop'] - .165, .30), back_print=('back', 0, -.22, .32))


@make('top')
def tee_boxy(g): return tee(g, **pick(g, dict(chest=.60, length_=.60, shoulder=.54, arm=.26, sleeve=.24, bicep=.235, cuff=.225, neck=.08, drop=.085), dict(chest=.53, length_=.54, shoulder=.47, arm=.23, sleeve=.21, bicep=.20, cuff=.19, neck=.078, drop=.085)))


@make('top')
def tee_over(g): return tee(g, **pick(g, dict(chest=.60, length_=.75, shoulder=.55, arm=.26, sleeve=.24, bicep=.225, cuff=.215, neck=.08, drop=.085), dict(chest=.55, length_=.70, shoulder=.50, arm=.24, sleeve=.22, bicep=.205, cuff=.195, neck=.08, drop=.085)))


@make('top')
def tee_fit(g): return tee(g, .018, **pick(g, dict(chest=.515, length_=.68, shoulder=.455, arm=.235, sleeve=.205, bicep=.185, cuff=.17, neck=.078, drop=.085), dict(sway_=.15, chest=.435, hem=.480, side=((.34, .385), (.42, .405)), length_=.52, shoulder=.375, arm=.20, sleeve=.15, bicep=.150, cuff=.135, neck=.078, drop=.085)))


@make('top', 'f')
def tee_baby(g): return tee(g, .012, .012, sway_=.10, chest=.415, hem=.365, side=((.34, .355),), length_=.425, shoulder=.36, arm=.19, sleeve=.12, bicep=.142, cuff=.13, neck=.085, drop=.095)


@make('top')
def tank(g): return tee(g, .016, **pick(g, dict(chest=.53, length_=.68, shoulder=.35, arm=.265, sleeve=0, neck=.085, drop=.115, slope=.03), dict(sway_=.15, chest=.42, hem=.455, side=((.34, .37), (.42, .395)), length_=.50, shoulder=.31, arm=.21, sleeve=0, neck=.092, drop=.11, slope=.03)))


@make('top')
def long_tee(g):
    if g == 'male': k = dict(chest=.56, length_=.68, shoulder=.49, arm=.25, sleeve=.60, bicep=.195, cuff=.105, neck=.078, drop=.08)
    else: k = dict(sway_=.15, chest=.42, hem=.475, side=((.34, .37), (.42, .395)), length_=.52, shoulder=.37, arm=.20, sleeve=.53, bicep=.145, cuff=.085, neck=.085, drop=.095)
    s, draw, m = tee(g, .018, .02, **k); return s, draw, m


@make('top')
def jersey(g):
    k = pick(g, dict(chest=.555, length_=.71, shoulder=.485, arm=.25, sleeve=.235, bicep=.205, cuff=.19, neck=.08, drop=.12, vneck=True), dict(chest=.52, length_=.66, shoulder=.45, arm=.23, sleeve=.21, bicep=.19, cuff=.18, neck=.08, drop=.12, vneck=True)); s, draw, m = tee(g, .016, .022, 'silk', **k)
    def more(C):
        draw(C)
        for p in ('sleeveL', 'sleeveR'): d, a = C.near(p, 'cuff', .06); C.colour(d < .022, 1)
        for p in SIDES: C.colour(C.near(p, 'neck', .06)[0] < .016, 1); [C.colour(C.near(p, 'side' + q, .06)[0] < .03, 1) for q in 'LR']
    return s, more, m


@make('top')
def hoodie(g):
    P, S = top(g, **pick(g, dict(chest=.62, hem=.52, side=((.60, .60),), length_=.69, shoulder=.55, arm=.27, sleeve=.60, bicep=.225, cuff=.115, neck=.09, drop=.07), dict(chest=.55, hem=.46, side=((.55, .53),), length_=.63, shoulder=.48, arm=.24, sleeve=.50, bicep=.20, cuff=.10, neck=.09, drop=.07))); L = pick(g, .69, .63); A = pick(g, .60, .50)
    cl = [((p, lambda x, y: y < -L + .055), .12) for p in SIDES] + [(('sleeve' + q, lambda x, y: y < -A + .055), .3) for q in 'LR']; sc = both(gathers([(p, -L) for p in SIDES], -.055, pick(g, .92, .94)), gathers([('sleeve' + q, -A) for q in 'LR'], -.055, pick(g, .84, .84))); c = sew(g, P, S, 'knit', over=UNDER[g], cling=cl, scale=sc); s = Shell(c); hood(s, g, round_neck(c))
    def draw(C):
        cuffs(C, ('sleeveL', 'sleeveR'), .06); [C.rib(*C.near(p, 'hem', .1), .06) for p in SIDES]; seams(C, S); w = pick(g, .17, .15); y = -L + .075; C.shape('front', [(-w, y), (w, y), (w, y + .06), (w * .62, y + .17), (-w * .62, y + .17), (-w, y + .06)], .0016, stitch=.004)
        for x in (-.035, .035): m = C.at('front') & (abs(C.p[..., 0] - x * (1 + (-.07 - C.p[..., 1]) * .5)) < .0032) & (C.p[..., 1] < -.075) & (C.p[..., 1] > -.25); C.h += m * .003; C.colour(m, 1)
        d, a = C.near('fall', 'low', .06); C.band(d, .020, .0010); C.stitch(d, a, .020, b=0); C.groove(np.where(C.at('fall'), abs(C.p[..., 0] - C.p[..., 0][C.at('fall')].mean()), 9.0))
    return s, draw, dict(print=('front', 0, -.24, .28), back_print=('back', 0, -.24, .32))


def hood(s, g, ids, back=.20, front=.035, puff=.030):
    """A hood lying on the back: it rises a little from the neckline, folds outwards and hangs, thick and soft, with a second layer inside."""
    collar(s, g, ids, stand=.040, fall=(back, front), spread=10, lean=-.004, shape=lambda f: front + (back - front) * np.clip(1 - f / .62, 0, 1) ** .75 + .012 * (1 - f), puff=puff); return s


def join(s, c, x):
    """Add a separately hung piece to a garment."""
    k, off = len(s.names), len(s.uv); s.names += c.names; s.uv = np.r_[s.uv, c.uv]; s.x = np.r_[s.x, x]; s.tri = np.r_[s.tri, c.tri + off]; s.piece = np.r_[s.piece, c.piece + k]; s.weld = np.r_[s.weld, c.weld + s.weld.max() + 1]; s.rings += [np.concatenate([np.asarray(q)[:-1] for _, q in p.edges]) for p in c.pieces]
    for e, v in c.edge.items(): s.edge[e] = v + off


# ------------------------------------------------------------------ shirts
OPEN = ('frontL', 'back', 'frontR')
NECK = [('frontL', 'neckL'), ('back', 'neck'), ('frontR', 'neckR')]
FRONT = [('frontL', 'frontL'), ('frontR', 'frontR')]


def shirt(g, tuck=False, open_=False, fabric='cotton', long=True, buttons=7, fall=(.043, .072), pocket=True, epaulettes=False, over=(), turn=True, stand=.028, bicep=.195, cuff=.115, sleeve=.60, length_=.72, pins=None, **k):
    P, S = top(g, length_=length_, sleeve=sleeve, bicep=bicep, cuff=cuff, open_front=True, **k); y = WAIST[g]; M = landmarks(g); low = -(M['hps'][1] + .045 - y) - .045; cl = [(('sleeve' + q, lambda x, yy: yy < -sleeve + .055), .4) for q in 'LR'] if long else []; hold = []
    if tuck: L = -low + .05; P, S = top(g, length_=L, sleeve=sleeve, bicep=bicep, cuff=cuff, open_front=True, **k); band = lambda x, yy: yy < low; hold = [((p, band), .3, y) for p in OPEN]; cl += [((p, band), .5) for p in OPEN]
    if not open_: S = S + [tuple(FRONT)]
    c = sew(g, P, S, fabric, hold=hold, cling=cl, over=tuple(over) if tuck else UNDER[g] + tuple(over), pins=pins); s = Shell(c); collar(s, g, chain(c, NECK), fall=fall, turn=turn, stand=stand)
    if tuck: s.cut(~(np.isin(s.piece, [s.names.index(p) for p in OPEN]) & (s.uv[:, 1] < low - .012)))
    nk = k.get('drop', .075)
    def draw(C):
        seams(C, S, but=FRONT); collar_lines(C); n = (low if tuck else -length_) + nk
        if open_: hem(C, FRONT, .028, False)
        else: placket(C, FRONT, -n, -nk, buttons)
        if not tuck: hem(C, [('frontL', 'hemL'), ('frontR', 'hemR'), ('back', 'hem')], .012, False)
        for q in 'LR':
            d, a = C.near('sleeve' + q, 'cuff', .1)
            if long: C.band(d, .058, .0010); C.stitch(d, a, .055, b=0); C.stitch(d, a, .004, b=0)
            else: C.band(d, .022, .0006); C.stitch(d, a, .020, b=0)
        if pocket: chest_pocket(C, 'frontL', pick(g, .115, .10), -nk - pick(g, .115, .11), pick(g, .11, .095), pick(g, .13, .11))
        if pocket == 2: chest_pocket(C, 'frontR', -pick(g, .115, .10), -nk - pick(g, .115, .11), pick(g, .11, .095), pick(g, .13, .11))
        d, a = C.near('back', 'neck', .2); C.groove(np.where(C.at('back'), abs(C.p[..., 1] + .105), 9), 0, .0014, .0005, .88)
    return s, draw, dict(tuck=tuck)


@make('top')
def shirt_tuck(g): return shirt(g, True, **pick(g, dict(chest=.56, hem=.51, shoulder=.465, arm=.245, neck=.075, drop=.075), dict(chest=.475, hem=.41, shoulder=.385, arm=.215, neck=.072, drop=.085, bicep=.165, cuff=.10, sleeve=.535, fall=(.040, .066))))


@make('top')
def shirt_short_tuck(g): return shirt(g, True, long=False, pocket=2, **pick(g, dict(chest=.56, hem=.51, shoulder=.465, arm=.245, neck=.075, drop=.075, sleeve=.235, bicep=.195, cuff=.185), dict(chest=.475, hem=.41, shoulder=.385, arm=.215, neck=.072, drop=.085, bicep=.17, cuff=.16, sleeve=.20, fall=(.040, .066))))


@make('top')
def shirt_out(g): return shirt(g, long=False, **pick(g, dict(chest=.565, length_=.71, shoulder=.475, arm=.25, neck=.075, drop=.075, sleeve=.245, bicep=.205, cuff=.20), dict(chest=.52, length_=.66, shoulder=.42, arm=.23, neck=.072, drop=.085, bicep=.185, cuff=.18, sleeve=.21, fall=(.040, .066))))


@make('top')
def shirt_wide(g):
    """The cropped boxy shirt with very wide sleeves."""
    return shirt(g, long=False, fall=(.045, .08), buttons=5, fabric='silk', **pick(g, dict(chest=.63, length_=.585, shoulder=.57, arm=.28, neck=.08, drop=.095, sleeve=.27, bicep=.27, cuff=.285), dict(chest=.55, length_=.52, shoulder=.49, arm=.25, neck=.078, drop=.095, sleeve=.235, bicep=.235, cuff=.245)))


@make('jacket')
def shirt_open(g): return shirt(g, open_=True, pins=yoke(g, .12, .02, .045, .013), long=False, fall=(.045, .08), fabric='cotton', over=((.9, 1.6, .007),), **pick(g, dict(chest=.62, length_=.64, shoulder=.55, arm=.275, neck=.085, drop=.10, sleeve=.265, bicep=.26, cuff=.27), dict(chest=.57, length_=.66, shoulder=.47, arm=.255, neck=.082, drop=.10, sleeve=.475, bicep=.215, cuff=.17)))


@make('top')
def polo(g):
    k = pick(g, dict(chest=.565, length_=.68, shoulder=.485, arm=.25, sleeve=.235, bicep=.20, cuff=.18, neck=.075, drop=.08), dict(sway_=.15, chest=.45, hem=.495, side=((.34, .41), (.42, .43)), length_=.52, shoulder=.38, arm=.205, sleeve=.15, bicep=.155, cuff=.14, neck=.072, drop=.085)); P, S, c = loose(g, 'knit', **k); s = Shell(c); collar(s, g, round_neck(c), stand=.022, fall=(.040, .060))
    def draw(C):
        seams(C, S); collar_lines(C); hem(C, [(p, 'hem') for p in SIDES]); cuffs(C, ('sleeveL', 'sleeveR'), .022); y = -k['drop']; C.shape('front', [(-.016, y + .02), (-.016, y - .13), (.016, y - .13), (.016, y + .02)], .0010, stitch=.003, open_top=3)
        for i in range(3): C.button('front', (0, y - .018 - i * .045), .0050, 1)
    return s, draw, dict(print=('front', pick(g, .10, .085), -.20, .05), back_print=('back', 0, -.22, .30))


# ------------------------------------------------------------------ trousers, shorts
def legs(g, fabric='denim', cuffed=False, belted=False, over_feet=.012, **k):
    """`waist` is the cloth's own width; it is gathered into a band that fits the body at `waist_at`."""
    waist = k['waist']; fit = girth(g, k['waist_at'] - .02) + .035; P, S, yw = trousers(g, band=min(1.0, fit / waist), **k); pc = [p + q for q in 'LR' for p in SIDES]; L = k['rise'] + k['inseam']; cl = [((p, lambda x, y: y > -.032), .5) for p in pc]; hold = [((p, 'waist' + p[-1]), .5, lambda uv: yw + uv[:, 1] * .8) for p in pc]
    if cuffed: cl += [((p, lambda x, y: y < -L + .05), .4) for p in pc]
    c = sew(g, P, S, fabric, hold=hold, cling=cl, scale=gathers([(p, 0.0) for p in pc], .034, min(1.0, fit / waist)), over=((-.1, .085, over_feet),)); s = Shell(c)
    if belted: belt(s, g, chain(c, [('frontL', 'waistL'), ('frontR', 'waistR'), ('backR', 'waistR'), ('backL', 'waistL')])[:-1])
    return P, S, s, yw


def front_side(q): return 1 if q == 'L' else -1


def jeans_lines(C, S, k, b=.75, pockets=True, plain=False):
    for q in 'LR':
        for p in SIDES:
            p += q; d, a = C.near(p, 'waist' + q, .08); C.band(d, .036, .0012); C.groove(d, .037, .0014, .0007, .78)
            if not plain: C.stitch(d, a, .004, b=b); C.stitch(d, a, .033, b=b)
            for e in ('out' + q, 'in' + q, 'crotch' + q):
                d, a = C.near(p, e, .03); C.groove(d)
                if not plain and p[0] == 'f' or e[0] == 'c': plain or C.stitch(d, a, .004, b=b)
            d, a = C.near(p, 'hem' + q, .06); C.band(d, .016 if not plain else .0, .0009); plain or C.stitch(d, a, .014, b=b)
    if not pockets: return
    for q in 'LR':
        sx = front_side(q); w = abs(C.g.uv[C.g.edge['front' + q, 'waist' + q]][:, 0]).max(); hp = w + .012
        if plain: line_ = np.array([[sx * (w - .035), -.037], [sx * (hp + .012), -.185]])
        else: line_ = np.array([[sx * (w - .095), -.037], [sx * (w - .090), -.066], [sx * (w - .070), -.092], [sx * (w - .035), -.106], [sx * (hp + .02), -.110]])
        d, a = C.near('front' + q, line_, .03); C.groove(d, 0, .0018, .0009, .66)
        if not plain: C.stitch(d, a, .004, b=b); C.stitch(d, a, .010, b=b)
        x = C.g.uv[C.g.edge['back' + q, 'waist' + q]]; cx, cy = x[:, 0].mean(), x[:, 1].mean() - .075
        if plain: d, a = C.near('back' + q, np.array([[cx - .065, cy], [cx + .065, cy]]), .03); C.groove(d, 0, .0018, .0009, .62)
        else: C.shape('back' + q, [(cx - .072, cy), (cx - .066, cy - .125), (cx, cy - .150), (cx + .066, cy - .125), (cx + .072, cy)], .0012, stitch=.004, b=0, open_top=None)
    # fly
    d, a = C.near('frontL', np.array([[.034, -.037], [.034, -.13], [.012, -.165], [0, -.17]]), .03); plain or C.stitch(d, a, 0, b=b); C.groove(d, 0, .0012, .0004, .9)
    if not plain: C.button('frontL', (.012, -.018), .0075, .5)


def fade(C, knees=.55, thighs=.6, amount=.35, k=None):
    """Worn, lighter denim on thighs, knees and seat: carried in the shade channel."""
    r, L = k['rise'], k['inseam']
    for q in 'LR':
        for p, y0, top_ in (('front', -r - .10, 1.0), ('back', -r + .06, .7)):
            m = C.at(p + q); mid = np.median(C.p[..., 0][m]); x = (C.p[..., 0] - mid) / .075; y = C.p[..., 1]; g1 = np.exp(-x ** 2) * (np.exp(-((y - y0) / .14) ** 2) * thighs * top_ + (np.exp(-((y + r + L * .47) / .10) ** 2) * knees if p == 'front' else 0)); C.shade[m] *= (1 + amount * g1)[m]


def whiskers(C, k, amount=.10):
    rng = np.random.default_rng(4)
    for q in 'LR':
        sx = front_side(q)
        for i in range(5): y = -.06 - k['rise'] * .22 * i * .75; d, a = C.near('front' + q, np.array([[sx * .01, y - .03 - rng.random() * .02], [sx * .06, y - .004], [sx * (.13 + rng.random() * .03), y + .018]]), .04); g1 = np.exp(-(d / .006) ** 2); C.shade *= 1 + amount * g1


def denim(g, worn=True, b=.75, pockets=True, fabric='denim', **k):
    P, S, s, yw = legs(g, fabric, **k)
    def draw(C): jeans_lines(C, S, k, b, pockets); worn and (fade(C, k=k), whiskers(C, k))
    return s, draw, dict(waist=yw)


@make('bottom')
def jeans_baggy(g): return denim(g, **pick(g, dict(waist=.95, waist_at=1.02, hip=1.05, thigh=.70, knee=.59, hem=.56, inseam=.785, rise=.235), dict(waist=.87, waist_at=1.045, hip=1.04, thigh=.66, knee=.56, hem=.54, inseam=.80, rise=.27)))


@make('bottom')
def jeans_straight(g): return denim(g, **pick(g, dict(waist=.84, waist_at=1.03, hip=.98, thigh=.60, knee=.46, hem=.42, inseam=.775, rise=.225), dict(waist=.745, waist_at=1.035, hip=1.00, thigh=.595, knee=.46, hem=.42, inseam=.765, rise=.245)))


@make('bottom', 'f')
def jeans_flare(g): return denim(g, waist=.745, waist_at=1.035, hip=1.00, thigh=.59, knee=.43, hem=.60, inseam=.79, rise=.245)


@make('bottom')
def jorts(g): return denim(g, **pick(g, dict(waist=1.03, waist_at=1.02, hip=1.06, thigh=.72, knee=.68, hem=.66, inseam=.42, rise=.235), dict(waist=.90, waist_at=1.045, hip=1.03, thigh=.63, knee=.56, hem=.54, inseam=.37, rise=.26)))


@make('bottom')
def cargos(g):
    k = pick(g, dict(waist=1.03, waist_at=1.02, hip=1.06, thigh=.70, knee=.58, hem=.50, inseam=.785, rise=.235), dict(waist=.94, waist_at=1.035, hip=1.05, thigh=.65, knee=.54, hem=.48, inseam=.785, rise=.26)); P, S, s, yw = legs(g, 'cotton', **k)
    def draw(C):
        jeans_lines(C, S, k, 0)
        for q in 'LR':
            for p in SIDES:
                e = C.g.uv[C.g.edge[p + q, 'out' + q]]; y = -k['rise'] - .20; x = np.interp(y, *(lambda o: (e[o, 1], e[o, 0]))(np.argsort(e[:, 1]))); sg = -np.sign(x); C.shape(p + q, [(x, y), (x + sg * .085, y), (x + sg * .085, y - .19), (x, y - .19)], .0045, .0016, stitch=.004); C.shape(p + q, [(x, y + .012), (x + sg * .09, y + .012), (x + sg * .09, y - .045), (x, y - .045)], .0025, .0014, stitch=.004)
    return s, draw, dict(waist=yw)


def crease(C, k):
    for q in 'LR':
        for p in SIDES:
            h = C.g.uv[C.g.edge[p + q, 'hem' + q]][:, 0].mean(); d, a = C.near(p + q, np.array([[h, -k['rise'] - k['inseam']], [h, -.10]]), .02); C.h += np.exp(-(d / .0022) ** 2) * .0011; C.shade *= 1 + .05 * np.exp(-(d / .003) ** 2)


def smart(g, pleats=0, belted=True, fabric='suit', **k):
    P, S, s, yw = legs(g, fabric, belted=belted, **k)
    def draw(C):
        jeans_lines(C, S, k, 0, plain=True); crease(C, k)
        if pleats:
            for q in 'LR':
                h = C.g.uv[C.g.edge['front' + q, 'hem' + q]][:, 0].mean(); sx = front_side(q)
                for i in range(pleats): d, a = C.near('front' + q, np.array([[h + sx * .028 * i, -.037], [h + sx * .028 * i, -.15]]), .02); C.groove(d, 0, .0022, .0014, .74)
        if belted: d, a = C.near('belt', 'low', .05); C.stitch(d, a, .004, b=0); d, a = C.near('belt', 'high', .05); C.stitch(d, a, .004, b=0); u = C.g.uv[C.g.piece == C.g.names.index('belt'), 0]; buckle(C, u.min())
    return s, draw, dict(waist=yw, belt=belted)


def buckle(C, u0, w=.026, h=.019, v=-.018):
    d = np.maximum(abs(C.p[..., 0] - u0 - w) - w, abs(C.p[..., 1] - v) - h); m = C.at('belt'); ring_ = m & (d < 0) & (d > -.0055); C.h += ring_ * .003; C.colour(ring_ | (m & (abs(C.p[..., 1] - v) < .0015) & (d < 0)), 1)


@make('bottom')
def trousers_office(g): return smart(g, **pick(g, dict(waist=.82, waist_at=1.055, hip=.985, thigh=.60, knee=.46, hem=.40, inseam=.765, rise=.24), dict(waist=.745, waist_at=1.04, hip=1.02, thigh=.61, knee=.47, hem=.41, inseam=.765, rise=.25)))


@make('bottom')
def trousers_wide(g): return smart(g, 2, **pick(g, dict(waist=.94, waist_at=1.055, hip=1.05, thigh=.72, knee=.62, hem=.56, inseam=.80, rise=.255), dict(waist=.88, waist_at=1.05, hip=1.06, thigh=.72, knee=.66, hem=.64, inseam=.80, rise=.265)))


@make('bottom', 'f')
def palazzo(g): return smart(g, 0, False, 'silk', waist=1.04, waist_at=1.05, hip=1.10, thigh=.80, knee=.84, hem=.92, inseam=.79, rise=.275)


@make('bottom')
def joggers(g):
    k = pick(g, dict(waist=1.0, waist_at=1.02, hip=1.03, thigh=.64, knee=.52, hem=.34, inseam=.80, rise=.235), dict(waist=.93, waist_at=1.03, hip=1.03, thigh=.62, knee=.49, hem=.31, inseam=.79, rise=.25)); P, S, s, yw = legs(g, 'knit', cuffed=True, **k)
    def draw(C):
        seams(C, S)
        for q in 'LR':
            for p in SIDES: C.rib(*C.near(p + q, 'waist' + q, .08), .036); C.rib(*C.near(p + q, 'hem' + q, .08), .05)
            for p in SIDES:
                for x in (.010, .022): C.colour(np.exp(-((C.near(p + q, 'out' + q, .05)[0] - x) / .003) ** 4), 1)
    return s, draw, dict(waist=yw)


@make('bottom')
def track_wide(g):
    k = pick(g, dict(waist=1.02, waist_at=1.02, hip=1.05, thigh=.69, knee=.58, hem=.54, inseam=.785, rise=.235), dict(waist=.95, waist_at=1.035, hip=1.04, thigh=.65, knee=.56, hem=.54, inseam=.79, rise=.26)); P, S, s, yw = legs(g, 'silk', **k)
    def draw(C):
        seams(C, S)
        for q in 'LR':
            for p in SIDES:
                C.rib(*C.near(p + q, 'waist' + q, .08), .036); d = C.near(p + q, 'out' + q, .06)[0]
                for x in (.006, .022): C.colour(np.exp(-((d - x) / .0042) ** 4), 1)
    return s, draw, dict(waist=yw)


@make('bottom')
def shorts_mesh(g):
    k = pick(g, dict(waist=1.04, waist_at=1.02, hip=1.07, thigh=.72, knee=.70, hem=.69, inseam=.30, rise=.235), dict(waist=.98, waist_at=1.035, hip=1.06, thigh=.68, knee=.66, hem=.65, inseam=.33, rise=.26)); P, S, s, yw = legs(g, 'silk', **k)
    def draw(C):
        seams(C, S)
        for q in 'LR':
            for p in SIDES: C.rib(*C.near(p + q, 'waist' + q, .08), .036); d = C.near(p + q, 'out' + q, .06)[0]; C.colour(d < .018, 1); d, a = C.near(p + q, 'hem' + q, .06); C.stitch(d, a, .02, b=0); C.colour(d < .010, 1)
    return s, draw, dict(waist=yw)


@make('bottom', 'f')
def leggings(g):
    k = dict(waist=.68, waist_at=1.05, hip=.90, thigh=.52, knee=.345, hem=.225, inseam=.735, rise=.25); P, S, s, yw = legs(g, 'jersey', **k)
    def draw(C): seams(C, S); [C.band(C.near(p + q, 'waist' + q, .08)[0], .06, .0006) for q in 'LR' for p in SIDES]
    return s, draw, dict(waist=yw)


# ------------------------------------------------------------------ skirts and gowns
def skirts(g, fabric, waist, waist_at=1.05, belted=False, **k):
    P, S = skirt(g, waist, waist_at, **k); pc = ('skirt_front', 'skirt_back'); gk = k.get('gather', 1.0); c = sew(g, P, S, fabric, hold=[((p, 'waist'), .5, waist_at) for p in pc], cling=[((p, lambda x, y: y > -.032), .5) for p in pc], scale=gathers([(p, 0.0) for p in pc], .034, min(1.0, (girth(g, waist_at - .02) + .03) / (waist * gk))), over=((-.1, .085, .010),), push=2.0); s = Shell(c)
    def draw(C):
        seams(C, S)
        for p in pc: d, a = C.near(p, 'waist', .08); C.band(d, .034, .0011); C.groove(d, .035, .0014, .0007, .8); d, a = C.near(p, 'hem', .06); C.band(d, .02, .0005); C.stitch(d, a, .02, b=0)
    return s, draw, dict(waist=waist_at)


@make('bottom', 'f')
def skirt_maxi(g): return skirts(g, 'cotton', .72, hip=1.06, hem=1.55, length_=.96, gather=1.75)


@make('bottom', 'f')
def skirt_pencil(g):
    s, draw, m = skirts(g, 'suit', .71, hip=.985, hem=.90, length_=.64)
    def more(C): draw(C); d, a = C.near('skirt_back', np.array([[0, -.64], [0, -.47]]), .02); C.groove(d, 0, .002, .0012, .55); d, a = C.near('skirt_back', np.array([[0, -.47], [0, 0]]), .02); C.groove(d)
    return s, more, m


@make('bottom', 'f')
def skirt_midi(g): return skirts(g, 'silk', .72, hip=1.10, hem=1.75, length_=.74, gather=2.1)


@make('bottom', 'f')
def skirt_denim(g):
    s, draw, m = skirts(g, 'denim', .72, hip=1.0, hem=1.16, length_=.92)
    def more(C):
        draw(C); b = .75
        for p in ('skirt_front', 'skirt_back'):
            for e, x in (('waist', .004), ('waist', .032), ('hem', .014)): d, a = C.near(p, e, .06); C.stitch(d, a, x, b=b)
            for e in ('sideL', 'sideR'): d, a = C.near(p, e, .03); C.stitch(d, a, .004, b=b)
            d, a = C.near(p, np.array([[0, -.92], [0, -.034]]), .03); C.groove(d); C.stitch(d, a, .004, b=b)
        for sx in (-1, 1): C.shape('skirt_back', [(sx * .055, -.09), (sx * .06, -.21), (sx * .11, -.23), (sx * .165, -.21), (sx * .17, -.09)], .0012, stitch=.004); d, a = C.near('skirt_front', np.array([[sx * .10, -.036], [sx * .105, -.07], [sx * .135, -.10], [sx * .24, -.105]]), .03); C.groove(d, 0, .0018, .0009, .66); C.stitch(d, a, .004, b=b)
        m_ = np.exp(-((abs(C.p[..., 0]) - .11) / .06) ** 2 - ((C.p[..., 1] + .34) / .2) ** 2); C.shade *= 1 + .25 * m_ * C.at('skirt_front')
    return s, more, m


@make('bottom', 'f')
def wrapper(g):
    """Two yards of cloth tied round the waist: a straight tube with the free end folded across the front."""
    s, draw, m = skirts(g, 'cotton', .74, hip=1.04, hem=1.10, length_=.98, gather=1.05)
    def more(C):
        draw(C); e = np.array([[-.085, 0], [-.10, -.45], [-.075, -.98]]); d, a = C.near('skirt_front', e, .03); C.groove(d, 0, .0026, .0022, .5); C.stitch(d, a, .008, b=0)
        for x0, x1 in ((.10, -.05), (.13, -.02), (.02, -.08)): d, a = C.near('skirt_front', np.array([[x0, -.02], [(x0 + x1) / 2, -.09], [x1, -.24]]), .03); C.groove(d, 0, .004, .0022, .82)
    return s, more, m


def gown(g, fabric, bodice, skirt_, waist_at=1.05, over=(), long=False, neckband=.012):
    """A bodice and a skirt sewn at the waist (the skirt gathers onto it when it is cut wider)."""
    M = landmarks(g); lift = .045; L = M['hps'][1] + lift - waist_at; P, S = top(g, length_=L, **bodice); Q, R = skirt(g, bodice['hem'] * 2, waist_at, **skirt_); T = S + R + [(('front', 'hem'), ('skirt_front', 'waist')), (('back', 'hem'), ('skirt_back', 'waist'))]; pc = ('skirt_front', 'skirt_back'); w = girth(g, waist_at) + .02; k = min(1.0, w / (bodice['hem'] * 2)); cl = [((p, lambda x, y: y < -L + .02), .25) for p in SIDES]
    if long: cl += [(('sleeve' + q, lambda x, y: y < -bodice['sleeve'] + .03), .4) for q in 'LR']
    c = sew(g, P + Q, T, fabric, frames=(170, 60), cling=cl, over=over, push=[(p, 2.0) for p in pc] + [('sleeve' + q, 1.5) for q in 'LR' if bodice.get('sleeve')]); s = Shell(c)
    def draw(C):
        seams(C, S + R); C.groove(C.near('front', 'hem', .03)[0]); C.groove(C.near('back', 'hem', .03)[0])
        for p in SIDES: d, a = C.near(p, 'neck', .05); C.band(d, neckband, .0006); C.stitch(d, a, neckband, b=0)
        for p in pc: d, a = C.near(p, 'hem', .06); C.band(d, .02, .0005); C.stitch(d, a, .02, b=0)
        if bodice.get('sleeve'): hem(C, [('sleeve' + q, 'cuff') for q in 'LR'], .016, False)
    return s, draw, dict(waist=waist_at, whole=True)


FIT = dict(chest=.435, hem=.355, side=((.30, .375),), shoulder=.375, arm=.205, neck=.085, drop=.11)


@make('dress', 'f')
def gown_midi(g): return gown(g, 'cotton', dict(FIT, sleeve=.14, bicep=.16, cuff=.165), dict(hip=1.10, hem=1.50, length_=.68, gather=1.75))


@make('dress', 'f')
def gown_maxi(g): return gown(g, 'silk', dict(FIT, sleeve=.20, bicep=.175, cuff=.185, chest=.445), dict(hip=1.08, hem=1.55, length_=.96, gather=1.65))


@make('dress', 'f')
def gown_fitted(g): return gown(g, 'jersey', dict(FIT, chest=.42, hem=.345, sleeve=.53, bicep=.145, cuff=.085, neck=.080, drop=.09), dict(hip=.955, hem=.86, length_=.66), long=True)


@make('dress', 'f')
def abaya(g):
    k = dict(chest=.56, hem=.86, side=((.55, .60),), length_=1.36, shoulder=.44, arm=.25, sleeve=.525, bicep=.20, cuff=.19, neck=.078, drop=.07); P, S = top(g, **k); c = sew(g, P, S, 'silk', frames=(170, 60), over=((-.1, .085, .010),)); s = Shell(c)
    def draw(C):
        seams(C, S); [C.band(C.near(p, 'neck', .05)[0], .02, .0006) for p in SIDES]; hem(C, [('front', 'hem'), ('back', 'hem')], .02, False)
        for q in 'LR': d, a = C.near('sleeve' + q, 'cuff', .1); C.colour((d > .012) & (d < .034), 1); C.colour((d > .042) & (d < .048), 1)
        for x in (.010, .022): C.colour(C.at('front') & (abs(abs(C.p[..., 0]) - x) < .0022) & (C.p[..., 1] > -.42), 1)
    return s, draw, dict(whole=True)


@make('dress', 'f')
def boubou(g):
    """The wide, flowing kaftan mothers and traders wear: one cloth, open at the sides for the arms."""
    k = dict(chest=.98, hem=.96, length_=1.33, shoulder=.96, arm=.38, sleeve=0, neck=.095, drop=.14, slope=.10, flat=True); P, S = top(g, **k); c = sew(g, P, S, 'silk', frames=(180, 60), push=0.0, over=((-.1, .085, .010),), pins=yoke(g, .13, .25, .09)); s = Shell(c); return s, native_lines(S, .05, .13, wide=.05), dict(whole=True)


@make('dress', 'f')
def shirt_dress(g): s, draw, m = shirt(g, long=False, buttons=9, pocket=True, fall=(.040, .066), chest=.52, hem=.70, side=((.40, .52),), length_=1.04, shoulder=.42, arm=.23, neck=.072, drop=.085, bicep=.185, cuff=.18, sleeve=.23); return s, draw, dict(whole=True)


@make('top', 'f')
def blouse_peplum(g): s, draw, m = gown(g, 'cotton', dict(FIT, sleeve=.17, bicep=.17, cuff=.19), dict(hip=1.12, hem=1.42, length_=.20, hip_at=.17, gather=1.35), over=UNDER['female']); return s, draw, {}


@make('top', 'f')
def blouse_batwing(g):
    k = dict(chest=.60, hem=.46, side=((.40, .54),), length_=.58, shoulder=.52, arm=.29, sleeve=.33, bicep=.225, cuff=.115, neck=.095, drop=.10); P, S, c = loose(g, 'silk', **k); s = Shell(c)
    def draw(C): seams(C, S); [C.band(C.near(p, 'neck', .05)[0], .014, .0006) for p in SIDES]; hem(C, [(p, 'hem') for p in SIDES], .014, False); hem(C, [('sleeve' + q, 'cuff') for q in 'LR'], .02, False)
    return s, draw, {}


@make('top', 'f')
def buba(g):
    """The loose round-necked blouse worn with a wrapper."""
    k = dict(chest=.62, length_=.60, shoulder=.50, arm=.27, sleeve=.38, bicep=.23, cuff=.22, neck=.095, drop=.12); P, S, c = loose(g, 'cotton', **k); s = Shell(c); return s, native_lines(S, .025, .12, wide=.03), {}


# ------------------------------------------------------------------ native wear
def native_lines(S, neck=.03, drop=.10, wide=.045, down=.20, stitchy=True):
    """Embroidery round the neck and down the chest, in the second colour."""
    def draw(C):
        seams(C, S)
        for p in SIDES:
            d, a = C.near(p, 'neck', .14); C.band(d, .010, .0008)
            for i in range(4): x = .012 + i * neck / 3.2; C.colour(np.exp(-((d - x - (np.sin(a * 2 * np.pi / .022) * .0030 if i % 2 else 0)) / .0016) ** 2), .95); C.h += np.exp(-((d - x) / .003) ** 2) * .0006
            hem(C, [(p, 'hem')], .02, False)
        m = C.at('front'); x, y = C.p[..., 0], C.p[..., 1]; v = (y + drop) / -down; body_ = m & (v > 0) & (v < 1); w = wide * (1 - .15 * v); wave = np.abs(np.sin(y * np.pi / .018 + np.where(x > 0, 0, np.pi / 2)))
        for i in range(3): C.colour(body_ * np.exp(-((abs(x) - w * (i + 1) / 3 - .003 * wave) / .0015) ** 2), .95)
        C.groove(np.where(body_, abs(x), 9), 0, .0014, .0006, .8)
        for q in 'LR':
            if 'sleeve' + q in C.g.names: d, a = C.near('sleeve' + q, 'cuff', .06); C.band(d, .02, .0005); C.colour(np.exp(-((d - .016) / .0016) ** 2), .9); C.colour(np.exp(-((d - .022 - np.sin(a * 2 * np.pi / .016) * .002) / .0014) ** 2), .9)
    return draw


@make('top', 'm')
def senator(g):
    """The plain long top with a small stand collar and hidden buttons, worn with matching trousers."""
    P, S = top(g, chest=.56, hem=.56, side=((.42, .535),), length_=.98, shoulder=.47, arm=.255, sleeve=.60, bicep=.195, cuff=.135, neck=.075, drop=.075); c = sew(g, P, S, 'suit', over=((.0, 1.07, .010),)); s = Shell(c); collar(s, g, round_neck(c), stand=.032, turn=False)
    def draw(C):
        seams(C, S); hem(C, [(p, 'hem') for p in SIDES] + [('sleeve' + q, 'cuff') for q in 'LR'], .02, False); C.shape('front', [(-.017, -.06), (-.017, -.36), (.017, -.36), (.017, -.06)], .0010, stitch=.003, open_top=3); chest_pocket(C, 'front', .125, -.20, .11, .13)
        for i in range(5): d = np.exp(-(((C.p[..., 1] + .11 + i * .05) / .0016) ** 2)) * (C.at('front') & (abs(C.p[..., 0]) < .05)); C.colour(d * (i % 1 == 0), .0)
        for q in 'LR':
            for p in SIDES: d, a = C.near(p, 'side' + q, .03); lowp = C.p[..., 1] < -.70; C.groove(np.where(lowp, d, 9), 0, .003, .0015, .5)
    return s, draw, dict(waist=None)


@make('top', 'm')
def kaftan(g):
    """Ankle length, for elders and Friday."""
    P, S = top(g, chest=.60, hem=.76, side=((.55, .62),), length_=1.38, shoulder=.49, arm=.27, sleeve=.60, bicep=.205, cuff=.16, neck=.075, drop=.075); c = sew(g, P, S, 'cotton', frames=(170, 60), over=((.0, 1.07, .010),)); s = Shell(c); collar(s, g, round_neck(c), stand=.030, turn=False); return s, native_lines(S, .024, .075, wide=.034, down=.26), dict(whole=True)


@make('top', 'm')
def buba_short(g):
    """The short loose native top with half sleeves that drivers and traders wear."""
    k = dict(chest=.60, length_=.80, shoulder=.50, arm=.27, sleeve=.26, bicep=.215, cuff=.21, neck=.078, drop=.10); P, S, c = loose(g, 'cotton', **k); s = Shell(c); return s, native_lines(S, .022, .10, wide=.026, down=.14), {}


@make('jacket', 'm')
def agbada(g):
    """The great robe: one wide cloth over both arms, worn over buba and trousers."""
    k = dict(chest=1.16, hem=1.10, length_=1.20, shoulder=1.12, arm=.54, sleeve=0, neck=.10, drop=.20, slope=.16, vneck=True, flat=True); P, S = top(g, **k); c = sew(g, P, S, 'suit', frames=(200, 70), push=0.0, over=((.0, 1.7, .012),), pins=yoke(g, .15, .36, .10)); s = Shell(c); return s, native_lines(S, .06, .20, wide=.085, down=.30), dict(robe=True)


# ------------------------------------------------------------------ jackets
def coat(g, fabric, turn=True, fall=(.045, .075), stand=.028, closed=False, ribbed=0.0, over=.008, shape=None, spread=28, collar_=True, scale=None, push=1.5, n=61, **k):
    """An open or buttoned jacket over other clothes. `ribbed`: hem and cuffs drawn in by elastic to this share."""
    P, S = top(g, open_front=True, **k); L, A = k['length_'], k.get('sleeve', 0); cl = []; sc = scale
    if ribbed: cl = [((p, lambda x, y: y < -L + .055), .10) for p in OPEN] + [(('sleeve' + q, lambda x, y: y < -A + .055), .3) for q in 'LR']; sc = both(gathers([(p, -L) for p in OPEN], -.055, ribbed), gathers([('sleeve' + q, -A) for q in 'LR'], -.055, .78))
    T = S + [tuple(FRONT)] if closed else S; c = sew(g, P, T, fabric, cling=cl, scale=sc, over=((.0, 1.05, .016), (1.05, 1.62, over)), push=push, pins=yoke(g, k['neck'] + .035, .02, .045, .006 + over)); s = Shell(c)
    if collar_: collar(s, g, chain(c, NECK), stand=stand, fall=fall, turn=turn, shape=shape, spread=spread, gap=.006 + over, n=n)
    return P, S, s


def edges_(C, k, b=.75, wide=.024, cuff=.045):
    hem(C, FRONT, wide, True, b); hem(C, [('frontL', 'hemL'), ('frontR', 'hemR'), ('back', 'hem')], .03, True, b); k.get('sleeve') and hem(C, [('sleeve' + q, 'cuff') for q in 'LR'], cuff, True, b)


def flap(C, piece, x, y, w=.105, h=.05, b=0.0, button=True, body_=.12):
    if body_: C.shape(piece, [(x - w / 2, y), (x - w / 2 + .008, y - body_), (x + w / 2 - .008, y - body_), (x + w / 2, y)], .0008, stitch=.004, b=0, open_top=3)
    C.shape(piece, [(x - w / 2 - .003, y + .004), (x - w / 2 - .003, y - h * .7), (x, y - h), (x + w / 2 + .003, y - h * .7), (x + w / 2 + .003, y + .004)], .0014, stitch=.004); button and C.button(piece, (x, y - h * .62), .006, b or 1)


@make('jacket')
def jacket_denim(g):
    k = pick(g, dict(chest=.60, hem=.565, side=((.52, .60),), length_=.63, shoulder=.505, arm=.265, sleeve=.60, bicep=.215, cuff=.125, neck=.082, drop=.085), dict(chest=.535, hem=.52, length_=.56, shoulder=.43, arm=.24, sleeve=.535, bicep=.185, cuff=.115, neck=.08, drop=.09)); P, S, s = coat(g, 'denim', fall=(.055, .080), **k)
    def draw(C):
        seams(C, S); edges_(C, k); collar_lines(C); m = .11
        for q in 'LR':
            sx = front_side(q); p = 'front' + q; flap(C, p, sx * m, -.225, .115, .05, 1); d, a = C.near(p, np.array([[0, -.215], [sx * .32, -.215]]), .03); C.groove(d); C.stitch(d, a, .004, b=.75)
            for x0, x1 in ((.075, .055), (.150, .165)): d, a = C.near(p, np.array([[sx * x0, -.27], [sx * x1, -k['length_'] + .03]]), .02); C.groove(d); C.stitch(d, a, .004, b=.75)
        d, a = C.near('back', np.array([[-.3, -.17], [.3, -.17]]), .03); C.groove(d); C.stitch(d, a, .004, b=.75)
        for i in range(5): C.button('frontL', (.012, -.11 - i * (k['length_'] - .14) / 4), .0075, 1)
        for p in OPEN: m_ = C.at(p); C.shade[m_] *= (1 + .16 * np.exp(-((C.p[..., 1] + .32) / .16) ** 2))[m_]
    return s, draw, dict(back_print=('back', 0, -.33, .30))


@make('jacket')
def jacket_varsity(g):
    """The college jacket: body in one colour, sleeves in another, striped ribs."""
    k = pick(g, dict(chest=.63, length_=.67, shoulder=.53, arm=.27, sleeve=.60, bicep=.22, cuff=.13, neck=.082, drop=.07), dict(chest=.57, length_=.60, shoulder=.46, arm=.245, sleeve=.54, bicep=.195, cuff=.12, neck=.08, drop=.075)); P, S, s = coat(g, 'cotton', turn=False, stand=.036, ribbed=.90, **k); L = k['length_']
    def draw(C):
        seams(C, S); [C.colour(C.at('sleeve' + q)) for q in 'LR']
        for p, e in (('frontL', 'hemL'), ('frontR', 'hemR'), ('back', 'hem')): d, a = C.near(p, e, .1); C.rib(d, a, .055); [C.colour(abs(d - x) < .005) for x in (.018, .038)]
        for q in 'LR':
            d, a = C.near('sleeve' + q, 'cuff', .1); C.rib(d, a, .055); m = d < .055; C.b[m] = 0; [C.colour(abs(d - x) < .005) for x in (.018, .038)]; sx = front_side(q); d, a = C.near('front' + q, np.array([[sx * .17, -L + .20], [sx * .205, -L + .09]]), .03); C.band(d, .009, .0010); C.groove(d, .0095)
        d, a = C.near('stand', 'high', .05); C.rib(d, a, .034); C.colour(abs(d - .010) < .004); [C.colour(abs(d - .022) < .004)]; hem(C, FRONT, .024, False)
        for i in range(6): C.button('frontL', (.012, -.09 - i * (L - .16) / 5), .0070, 1)
    return s, draw, dict(print=('frontL', pick(g, .125, .11), -.22, .10), back_print=('back', 0, -.28, .30))


@make('jacket', 'm')
def jacket_blouson(g):
    """The short, plain bomber or leather jacket."""
    k = dict(chest=.61, length_=.64, shoulder=.505, arm=.265, sleeve=.60, bicep=.215, cuff=.125, neck=.082, drop=.08); P, S, s = coat(g, 'suit', ribbed=.90, fall=(.050, .080), **k); L = k['length_']
    def draw(C):
        seams(C, S); collar_lines(C); hem(C, FRONT, .022, False)
        for p, e in (('frontL', 'hemL'), ('frontR', 'hemR'), ('back', 'hem')): C.rib(*C.near(p, e, .1), .055)
        cuffs(C, ('sleeveL', 'sleeveR')); [C.colour(C.near(*e, .03)[0] < .0045) for e in FRONT]
        for q in 'LR': sx = front_side(q); d, a = C.near('front' + q, np.array([[sx * .15, -L + .22], [sx * .20, -L + .09]]), .03); C.band(d, .010, .0011); C.groove(d, .0105); d, a = C.near('front' + q, np.array([[0, -.20], [sx * .32, -.23]]), .02); C.groove(d); C.stitch(d, a, .004, b=0)
    return s, draw, {}


@make('jacket')
def cardigan(g):
    k = pick(g, dict(chest=.57, length_=.69, shoulder=.475, arm=.255, sleeve=.60, bicep=.205, cuff=.11, neck=.08, drop=.26), dict(chest=.52, length_=.60, shoulder=.415, arm=.235, sleeve=.53, bicep=.18, cuff=.10, neck=.082, drop=.24)); P, S, s = coat(g, 'knit', collar_=False, over=.007, vneck=True, **k)
    def draw(C):
        seams(C, S)
        for p, e in FRONT + NECK: C.rib(*C.near(p, e, .06), .026, .0045)
        for p, e in (('frontL', 'hemL'), ('frontR', 'hemR'), ('back', 'hem')): C.rib(*C.near(p, e, .1), .05)
        cuffs(C, ('sleeveL', 'sleeveR'), .05); y0 = -k['drop'] - .02
        for i in range(5): C.button('frontL', (.013, y0 - i * (k['length_'] + y0 - .03) / 4), .0075, 1)
        for q in 'LR': sx = front_side(q); y = -k['length_'] + .19; C.shape('front' + q, [(sx * .055, y), (sx * .055, y - .125), (sx * .165, y - .125), (sx * .165, y)], .0014, stitch=.004)
        C.h += .00035 * np.sin(C.p[..., 0] / .0042 * 2 * np.pi) * np.sin(C.p[..., 1] / .0060 * 2 * np.pi)
    return s, draw, {}


LAPEL = lambda g: (lambda f: np.interp(f, [0, .20, .37, .395, .415, .435, .92, 1], [.042, .048, .058, .056, .040, pick(g, .100, .088), .026, .004]))


@make('jacket')
def blazer(g):
    k = pick(g, dict(chest=.565, hem=.555, side=((.42, .535),), length_=.76, shoulder=.475, arm=.25, sleeve=.605, bicep=.20, cuff=.145, neck=.082, drop=.36, back=.015), dict(chest=.50, hem=.545, side=((.38, .435), (.50, .49)), length_=.68, shoulder=.405, arm=.23, sleeve=.545, bicep=.175, cuff=.125, neck=.08, drop=.34, back=.015)); P, S, s = coat(g, 'suit', closed=True, shape=LAPEL(g), n=121, stand=.026, vneck=True, over=.010, **k)
    def draw(C):
        seams(C, S, but=FRONT); L = k['length_']
        for e in FRONT: d, a = C.near(*e, .03); C.groove(np.where(C.p[..., 1] < -k['drop'], d, 9), 0, .0022, .0014, .5)
        y = -L * .70; x = pick(g, .135, .115); [flap(C, 'front' + q, front_side(q) * x, y, .13, .045, 0, False, 0) for q in 'LR']; C.shape('frontL', [(x - .045, -.245), (x - .045, -.268), (x + .045, -.262), (x + .045, -.239)], .0012, stitch=0)
        for i in range(2): C.button('frontL', (.014, -k['drop'] - .015 - .10 * i), .0085, .6)
        for q in 'LR':
            d, a = C.near('front' + q, np.array([[front_side(q) * x * .82, -.24], [front_side(q) * x * .9, y]]), .02); C.groove(d, 0, .0014, .0006, .9)
            for i in range(3): C.button('sleeve' + q, (-(k['cuff'] * .82) * front_side(q), -k['sleeve'] + .035 + i * .018), .0055, .6)
        for q in 'LR': d, a = C.near('back', np.array([[front_side(q) * .10, -L], [front_side(q) * .095, -L + .20]]), .02); C.groove(d, 0, .0024, .0014, .5)
        d, a = C.near('back', np.array([[0, 0], [0, -L]]), .02); C.groove(d); d, a = C.near('fall', 'low', .03); C.band(d, .004, -.0003)
        n = [i for i, r in enumerate(s.names) if r == 'fall'][0]; u = s.uv[s.piece == n, 0]; U = u.max()
        for t in (.265, .735): d = np.where(C.at('fall'), abs(C.p[..., 0] - U * t), 9); C.groove(d, 0, .0016, .0008, .72)
    return s, draw, dict(tie=True)


@make('jacket')
def waistcoat(g):
    k = pick(g, dict(chest=.535, hem=.515, side=((.42, .505),), length_=.60, shoulder=.385, arm=.265, sleeve=0, neck=.09, drop=.27), dict(chest=.465, hem=.47, side=((.36, .405),), length_=.52, shoulder=.325, arm=.235, sleeve=0, neck=.088, drop=.25)); P, S, s = coat(g, 'suit', closed=True, collar_=False, vneck=True, over=.008, **k); L = k['length_']
    def draw(C):
        seams(C, S, but=FRONT); [C.band(C.near(p, e, .03)[0], .007, .0006) for p, e in NECK + [(p, 'arm' + q) for p, q in (('frontL', 'L'), ('frontR', 'R'), ('back', 'L'), ('back', 'R'))]]
        for e in FRONT: C.groove(C.near(*e, .03)[0], 0, .0020, .0012, .55)
        for i in range(5): C.button('frontL', (.013, -k['drop'] - .015 - i * (L - k['drop'] - .05) / 4), .0070, .6)
        for q in 'LR': sx = front_side(q); y = -L + .13; C.shape('front' + q, [(sx * .055, y - .012), (sx * .055, y - .030), (sx * .15, y - .012), (sx * .15, y + .006)][::1], .0012, stitch=0)
        C.colour(np.where(C.at('back'), .0, 0))
    return s, draw, dict(tie=True)


# ------------------------------------------------------------------ work clothes
@make('top', 'm')
def coverall_top(g):
    """What okada riders wear over everything: grey or navy with a bright yoke and strips."""
    k = dict(chest=.62, length_=.74, shoulder=.52, arm=.27, sleeve=.60, bicep=.22, cuff=.14, neck=.082, drop=.08); P, S, s = coat(g, 'cotton', closed=True, fall=(.050, .078), over=.004, **k)
    def draw(C):
        seams(C, S, but=FRONT); collar_lines(C); [C.groove(C.near(*e, .03)[0], 0, .002, .001, .6) for e in FRONT]
        for p in OPEN: y = C.p[..., 1]; C.colour(C.at(p) & (y > -.205)); C.groove(np.where(C.at(p), abs(y + .205), 9)); C.colour(C.at(p) & (abs(y + .40) < .022))
        for q in 'LR': C.colour(C.at('sleeve' + q) & (abs(C.p[..., 1] + .33) < .022)); flap(C, 'front' + q, front_side(q) * .125, -.235, .115, .05, 0)
    return s, draw, dict(back_print=('back', 0, -.13, .22))


@make('top')
def shirt_guard(g):
    s, draw, m = shirt(g, True, long=False, pocket=False, **pick(g, dict(chest=.56, hem=.51, shoulder=.465, arm=.245, neck=.075, drop=.075, sleeve=.235, bicep=.195, cuff=.185), dict(chest=.475, hem=.41, shoulder=.385, arm=.215, neck=.072, drop=.085, bicep=.17, cuff=.16, sleeve=.20, fall=(.040, .066))))
    def more(C):
        draw(C); x, y = pick(g, (.115, -.195), (.10, -.19)); [flap(C, 'front' + q, front_side(q) * x, y, .105, .048, 0) for q in 'LR']; w = pick(g, .465, .385) / 2
        for q in 'LR': sx = front_side(q); a = np.array([sx * w * .99, -.045]); b = np.array([sx * (w * .42), -.012]); n = np.array([sx * .012, .024]); C.shape('front' + q, [a, b, b - [0, .024], a - [0, .024]] if sx < 0 else [b, a, a - [0, .024], b - [0, .024]], .0018, stitch=.003, b=.0); C.button('front' + q, tuple(b * .92 + a * .08 - [0, .012]), .005, 1)
        for q in 'LR': m_ = C.at('sleeve' + q) & (abs(C.p[..., 1] + .085) < .030) & (abs(abs(C.p[..., 0]) - .01) < .024); C.colour(m_, .9); C.h += m_ * .0008
    return s, more, m


@make('over')
def apron(g):
    M = landmarks(g); y0 = pick(g, 1.32, 1.23); w = pick(g, 1.06, 1.05); L = pick(g, .80, .74); a = y0 - w; w1 = pick(g, .27, .225); w2 = pick(g, .30, .25); e = through((.13, 0), (.15, -a * .45), (w1, -a), tension=1)
    E = [('hem', line((-w2, -L), (w2, -L))), ('side', np.r_[line((w2, -L), (w1 + .015, -a - .02)), e[::-1]]), ('bib', line((.13, 0), (-.13, 0))), ('other', np.r_[e * [-1, 1], line((-w1 - .015, -a - .02), (-w2, -L))])]
    def place(p): half = np.interp(p[:, 1], [-L, -a, 0], [.42, .34, .26]); q = around(g, np.full(len(p), 0.) + y0 + p[:, 1], half, p[:, 0] / half * np.pi / 2, 1, 1.12); q[:, 2] += .02; return q
    def pins(c): i = np.where(c.pick('apron', lambda x, y: ((abs(x) > .11) & (y > -.012)) | ((abs(x) > w1 - .012) & (abs(y + a + .005) < .014))))[0]; return i, outside(g, c.x[i], .024, True)
    c = sew(g, [Piece('apron', E, place, 'torso')], [], 'cotton', over=((-.1, 1.7, .018),), pins=pins); s = Shell(c); P = s.x; top_ = [P[c.edge['apron', 'bib'][k]] for k in (0, -1)]; hp = M['hps']
    way = np.array([top_[0], [hp[0] + .015, hp[1] + .02, hp[2] + .03], [0, hp[1] + .015, hp[2] - .075], [-hp[0] - .015, hp[1] + .02, hp[2] + .03], top_[1]]); t = np.linspace(0, 1, 25); loop = np.stack([np.interp(t, [0, .3, .5, .7, 1], way[:, k]) for k in range(3)], 1); loop = outside(g, loop, .016, True); loop[1:-1] = (loop[:-2] + 2 * loop[1:-1] + loop[2:]) / 4; loop = outside(g, loop, .014); side = np.cross(np.gradient(loop, axis=0), field(g, loop)[1]); side *= .009 / np.linalg.norm(side, axis=1, keepdims=True)
    s.grid('loop', np.stack([loop - side, loop + side], 1), t[:, None] * [.7, .7], np.ones((25, 1)) * [0, .018])
    y = y0 - a - .012; th = np.linspace(np.pi / 2 * .9, np.pi * 2 - np.pi / 2 * .9, 31); ring = around(g, np.full(31, y), .0, 0 * th, 1)
    ys, R = rings(g); A, z0, z1 = (np.interp(y, ys, R[:, q]) for q in (1, 2, 3)); X = np.stack([np.sin(th) * (A + .02), np.full(31, y), (z0 + z1) / 2 + np.cos(th) * ((z1 - z0) / 2 + .02)], 1); X = outside(g, X, .021, True); s.grid('tie', np.stack([X - [0, .012, 0], X + [0, .012, 0]], 1), np.linspace(0, .8, 31)[:, None] * [1, 1], np.ones((31, 1)) * [0, .024])
    def draw(C): [C.band(C.near('apron', e, .05)[0], .012, .0006) for e in ('hem', 'side', 'bib', 'other')]; C.stitch(*C.near('apron', 'side', .05), .010, b=0); C.shape('apron', [(-.13, -a - .10), (.13, -a - .10), (.13, -a - .27), (-.13, -a - .27)][::-1], .0016, stitch=.004); C.groove(C.near('apron', line((0, -a - .10), (0, -a - .27)), .02)[0])
    return s, draw, {}


@make('neck', 'm')
def necktie(g):
    """Lies on the shirt from the collar to the belt."""
    M = landmarks(g); y0 = M['hps'][1] - .052; n = 44; v = np.linspace(0, .455, n); w = np.interp(v, [0, .004, .036, .044, .40, .455], [.017, .019, .012, .017, .043, .001]); X = np.zeros((n, 7, 3)); u = np.linspace(-1, 1, 7); X[..., 0] = w[:, None] * u; X[..., 1] = y0 - v[:, None]; X[..., 2] = .32; go = np.ones(X.shape[:2], bool)
    for _ in range(160): d, _n = field(g, X.reshape(-1, 3)); go &= (d.reshape(go.shape) > .013); X[go, 2] -= .0018
    z = X[..., 2].max(1); 
    for i in range(1, n): z[i] = max(z[i], z[i - 1] - .0012)  # it hangs, so it does not follow hollows
    X[..., 2] = z[:, None] + .004 * (1 - u ** 2) + .010 * np.exp(-((v[:, None] - .018) / .016) ** 2) * (1 - u ** 2 * .6); s = Shell(); s.grid('tie', X[:, ::-1], (w[:, None] * u)[:, ::-1], -v[:, None] * np.ones(7), flip=True); s.edge['tie', 'low'] = s.edge['tie', 'low']
    def draw(C): d = np.where(C.at('tie'), abs(C.p[..., 1] + .040), 9); C.groove(d, 0, .0026, .003, .45); x = C.p[..., 0] + C.p[..., 1]; C.colour(C.at('tie') & (np.mod(x, .034) < .010), 1)
    return s, draw, {}


# ------------------------------------------------------------------ rain
def rain_coat(g, fabric, hood_up=True, strips=True, **k):
    P, S = top(g, open_front=True, split=True, **k); Q, R = hood_pieces(g); T = S + [tuple(FRONT)] + R; top_y = landmarks(g)['form'][:, 1].max(); c = sew(g, P + Q, T, fabric, frames=(170, 60), over=((.0, 1.05, .014), (1.05, top_y - .27, .010), (top_y - .26, 9, .020)), push=1.0); s = Shell(c)
    def draw(C):
        seams(C, S, but=FRONT); C.groove(C.near('hoodL', 'crown', .03)[0]); C.groove(C.near('hoodR', 'crown', .03)[0]); hem(C, [('hood' + q, 'face') for q in 'LR'], .022, False); hem(C, [('frontL', 'hemL'), ('frontR', 'hemR'), ('back', 'hem')], .02, False); hem(C, [('sleeve' + q, 'cuff') for q in 'LR'], .02, False)
        for e in FRONT: d, a = C.near(*e, .06); C.band(d, .026, .0010); C.groove(d, .027)
        for i in range(6): C.button('frontL', (.013, -.11 - i * .14), .0070, 1 if not strips else .0)
        if not strips: return
        for q in 'LR': C.colour(C.at('front' + q) & (abs(abs(C.p[..., 0]) - pick(g, .125, .11)) < .0125) & (C.p[..., 1] < -.06) & (C.p[..., 1] > -.50)); C.colour(C.at('sleeve' + q) & (abs(C.p[..., 1] + .33) < .0135))
        for p in OPEN: C.colour(C.at(p) & (abs(C.p[..., 1] + .50) < .0135))
        for q in 'LR': flap(C, 'front' + q, front_side(q) * .13, -.60, .15, .055, 0, False, 0)
    return s, draw, dict(hood=True, shine=True)


@make('rain')
def raincoat_long(g): return rain_coat(g, 'suit', **pick(g, dict(chest=.68, hem=.76, length_=1.12, shoulder=.54, arm=.29, sleeve=.62, bicep=.24, cuff=.17, neck=.095, drop=.085), dict(chest=.61, hem=.72, length_=1.05, shoulder=.47, arm=.27, sleeve=.56, bicep=.215, cuff=.155, neck=.09, drop=.085)))


@make('rain')
def raincoat_nylon(g):
    """The thin market kind: a few pieces of nylon with wide sleeves cut in one with the body."""
    s, draw, m = rain_coat(g, 'silk', strips=False, **pick(g, dict(chest=.78, hem=.80, side=((.46, .74),), length_=1.02, shoulder=.66, arm=.38, sleeve=.50, bicep=.31, cuff=.19, neck=.10, drop=.09), dict(chest=.72, hem=.78, side=((.44, .69),), length_=.98, shoulder=.60, arm=.36, sleeve=.46, bicep=.29, cuff=.18, neck=.095, drop=.09))); return s, draw, dict(m, thin=True)


# ------------------------------------------------------------------ veils
def veil(g, reach, wide):
    """A hijab or khimar: two halves sewn over the crown and under the chin, pinned round the face."""
    chin, z0 = face_edge(g, 9)[-1], face_edge(g, 9)[0][2] + .008; c = z0 - chin[2]; r = reach  # u runs from the forehead backwards, v up from the chin
    face = through((.008, .185), (.030, .172), (.066, .135), (.090, .085), (.094, .040), (.080, .010), (c, 0), tension=.5); crown = through((wide, -r * .93), (wide * .60 + .10, -r * .45), (.262, .02), (.246, .150), (.200, .243), (.110, .282), (.040, .250), (.008, .185), tension=.5)
    E = [('chin', line((c, 0), (-.02 - r * .06, -r))), ('hem', bezier((-.02 - r * .06, -r), (wide * .3, -r * 1.10), (wide * .7, -r * 1.08), (wide, -r * .93))), ('crown', crown), ('face', face)]
    def place(p, sx): v = p[:, 1]; low = np.clip(-v / .16, 0, 1); return np.stack([sx * (.098 + .21 * low ** .8), chin[1] + v, z0 - p[:, 0] * sx], 1)
    P = [Piece('veil' + q, E if sx > 0 else mirror(E), (lambda p, sx=sx: place(p, sx)), 'head') for q, sx in (('L', 1), ('R', -1))]; S = [(('veilL', 'chin'), ('veilR', 'chin')), (('veilL', 'crown'), ('veilR', 'crown'))]
    def pins(c):
        I, X = [], []
        for q, sx in (('L', 1), ('R', -1)): i = np.asarray(c.edge['veil' + q, 'face']); i = i[np.argsort(-c.uv[i, 1])]; I.append(i); X.append(face_edge(g, len(i)) * [sx, 1, 1]); i = np.asarray(c.edge['veil' + q, 'crown']); u = c.uv[i]; i, u = i[u[:, 1] > .13][:], u[u[:, 1] > .13]; keep = ~np.isin(i, I[-1]); i, u = i[keep], u[keep]; I.append(i); X.append(outside(g, np.stack([0 * u[:, 0], np.minimum(chin[1] + u[:, 1], landmarks(g)['form'][:, 1].max() + .03), z0 - np.abs(u[:, 0]) * .92], 1), .008, True) * [0, 1, 1])  # and on the crown, as over an under-cap
        return np.concatenate(I), np.concatenate(X)
    c = sew(g, P, S, 'jersey', frames=(170, 60), pins=pins, over=((.0, landmarks(g)['form'][:, 1].max() - .27, .010), (landmarks(g)['form'][:, 1].max() - .25, 9, .006)), push=0.0); s = Shell(c)
    def draw(C): [C.groove(C.near('veil' + q, 'crown', .03)[0], 0, .0014, .0003, .95) for q in 'LR']; hem(C, [('veil' + q, e) for q in 'LR' for e in ('face', 'hem')], .010, False)
    return s, draw, dict(hair='none')


@make('veil', 'f')
def hijab(g): return veil(g, .24, .42)


@make('veil', 'f')
def khimar(g): return veil(g, .56, .62)
