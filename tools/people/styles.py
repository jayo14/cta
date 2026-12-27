"""The hairstyles seen on campus, one function each. A style returns its geometry and the picture painted on the scalp."""
import numpy as np
import body, faces, mh, scalp, skin
from hair import Hair, across, ball, cards, dense, hang, on, rim, rows, shells, tube, _cap
from mh import BI, smooth
from skin import noise

ALL = {}
def make(*sexes):
    def deco(f):
        for g in sexes: ALL[g[0] + '_' + f.__name__] = (f, g)
        return f
    return deco


F, M = 'female', 'male'
SWING = lambda m, a=.12, b=.75: smooth(a, b, np.linspace(0, 1, m))


def plaits(H, P, N, r=.0052, tile='plait', pitch=.0135, taper=True):
    """Cornrows: half plaits lying on the scalp."""
    m = P.shape[1]; f = np.linspace(0, 1, m); w = r * (smooth(-.02, .16, f) * .55 + .45) if taper else np.full(m, r); tube(H, P, np.broadcast_to(w, P.shape[:2]), tile, pitch, 4, half=N); return H


def tails(H, P, length, r=.0046, tile='plait', pitch=.0125, comb=(0, 0, -2.0), nodes=20, sides=5, seed=1, back=None, **k):
    """Hanging ends that go on from the last points of the lines P."""
    a, b = P[:, -2], P[:, -1]; X = hang(H.g, b, b - a + [0, -.002, 0], length, r, nodes, np.broadcast_to(np.asarray(comb, float), (len(P), 3)), seed=seed, **k); tube(H, X, r, tile, pitch, sides, swing=SWING(nodes)); return X


# ------------------------------------------------------------------ plaits along the scalp
def back_rows(g, n=9, spread=82, tail=.40, bend=.05, m=30):
    """Lines from the forehead to the nape: the all back."""
    t = np.linspace(-spread, spread, n); s = rim(g, t, .003); e = np.stack([np.sin(np.radians(t)) * .43, -np.full(n, tail + .36) - .15 * np.cos(np.radians(t))], 1); return rows(g, s, e, bend * np.sign(t) * np.abs(t) / spread, m)


@make(F, M)
def all_back(g):
    """Straight back, short ends at the nape."""
    H = Hair(g); c, P, N = back_rows(g, 9 if g == F else 10); plaits(H, P, N, .0060); tails(H, P, .06 if g == F else .035, .0042, nodes=8, comb=(0, -2, 0)); return H, scalp.partings(g, 0, across(g, [dense(p) for p in P]))


@make(F)
def all_back_long(g):
    """The all back ending in long thin braids that hang in front of and behind the shoulders."""
    H = Hair(g); c, P, N = back_rows(g, 10); plaits(H, P, N, .0056); a, b = P[:, -2], P[:, -1]; k = 4; S = np.repeat(b, k, 0) + np.random.default_rng(4).normal(size=(len(b) * k, 3)) * .003; sx = np.sign(np.repeat(P[:, 0, 0], k)); W = np.repeat(b - a, k, 0) + np.stack([sx * .01, 0 * sx - .004, 0 * sx], 1); front = (np.arange(len(S)) % k < 2) & (np.abs(S[:, 0]) > .012)
    comb = np.stack([sx * 2.2, 0 * sx, np.where(front, 4.5, -1.5)], 1); X = hang(g, S, W, .52, .0036, 24, comb, seed=3, ahead=front); tube(H, X, .0036, 'plait', .0105, 4, swing=SWING(24)); return H, scalp.partings(g, 0, across(g, [dense(p) for p in P]))


@make(F)
def feed_in(g):
    """Six thick stitched rows running into long, thick braids."""
    H = Hair(g); c, P, N = back_rows(g, 6, 70, bend=.09); plaits(H, P, N, .0095, pitch=.020); X = tails(H, P, .56, .0085, pitch=.021, nodes=24, sides=6, comb=(0, 0, -1.5)); return H, scalp.partings(g, 0, across(g, [dense(p) for p in P]), width=.20)


@make(F)
def shuku(g):
    """Rows from all round the head up to the crown, and a fall of thick braids from there."""
    H = Hair(g); t = np.linspace(-180, 180, 17)[:-1] + 11; s = rim(g, t, .003); top = np.array([0, -.10]); e = top + np.stack([np.sin(np.radians(t)), np.cos(np.radians(t))], 1) * .115; c, P, N = rows(g, s, e, .06, 24); plaits(H, P, N, .0058); b, nb = on(g, top[None] + np.random.default_rng(2).normal(size=(12, 2)) * .045, .010); d = b - b.mean(0) + nb * .03; X = hang(g, b, d + [0, .02, -.01], .46, .0066, 22, np.stack([np.sign(b[:, 0]) * 1.5, 0 * b[:, 0], np.full(12, -3.0)], 1), seed=5); tube(H, X, .0066, 'plait', .017, 5, swing=SWING(22)); pc, nc = on(g, top[None], .010); ball(H, pc[0], (.030, .014, .030), 'plait', solid=True, res=8)
    return H, scalp.partings(g, 0, across(g, [dense(p) for p in P]))


@make(F)
def fulani(g):
    """One row down the middle, rows back beside it, and beaded braids falling in front of the ears."""
    H = Hair(g); s = np.r_[rim(g, [0], .003), rim(g, [-22, -46, 22, 46], .003)]; e = np.array([[0, -.62], [-.13, -.60], [-.30, -.50], [.13, -.60], [.30, -.50]]); c, P, N = rows(g, s, e, [0, -.10, -.14, .10, .14], 30); plaits(H, P, N, .0066)
    side = np.array([68, 84, 100]); s2 = np.concatenate([np.stack([sx * np.array([.10, .16, .20]), np.array([.12, .00, -.12])], 1) for sx in (1, -1)]); e2 = np.r_[rim(g, side, .004), rim(g, -side, .004)]; c2, P2, N2 = rows(g, s2, e2, np.r_[np.full(3, .10), np.full(3, -.10)], 18); plaits(H, P2, N2, .0056)
    tails(H, P, .50, .0050, nodes=22, comb=(0, 0, -1)); sx = np.sign(P2[:, 0, 0]); X = hang(g, P2[:, -1], np.stack([sx * .3, -1 + 0 * sx, .35 + 0 * sx], 1), .40, .0040, 20, np.stack([sx * .8, 0 * sx, np.where(np.arange(6) % 3 == 2, -2.0, 3.5)], 1), seed=6); tube(H, X, .0040, 'plait', .0115, 5, swing=SWING(20))
    for q in X:  # beads near the ends
        for j in (15, 17): d = q[j + 1] - q[j]; d /= np.linalg.norm(d); tube(H, np.stack([q[j] - d * .005, q[j] - d * .004, q[j] + d * .004, q[j] + d * .005])[None], np.array([[.0045, .0066, .0066, .0045]]), 'loc', .05, 6, swing=np.full(4, .8), second=1.0, end=1.0)
    return H, scalp.partings(g, 0, across(g, [dense(p) for p in np.concatenate([P])] + [dense(p) for p in P2]))


# ------------------------------------------------------------------ free braids and twists
def grid(g, size=.115):
    """Roots in brick pattern over the whole hairy part of the head, on the chart."""
    out = []; k = 0; y = -.98
    while y < .98: x = np.arange(-1, 1, size) + (size / 2 if k % 2 else 0) - size * .25; out.append(np.stack([x, np.full(len(x), y)], 1)); y += size * .92; k += 1
    c = np.concatenate(out); p, n = on(g, c); ok = np.isfinite(p[:, 0]); d = np.where(ok, scalp.inside(g, np.nan_to_num(p)), -1); return c[d > .004]


def combed(g, c, n, part=0.0, front=.5, spread=1.5, ahead=3.0, up=.20, seed=1):
    """Which way hair with roots at c is combed: to both sides of a parting that ends at the crown, and straight down behind it. Returns first directions and the push while it settles."""
    rng = np.random.default_rng(seed); line = part * np.clip(c[:, 1] * 1.6 + .30, 0, 1); d = c[:, 0] - line; sx = np.where(np.abs(d) < 1e-3, rng.choice([-1, 1], len(c)), np.sign(d)); behind = smooth(.12, -.12, c[:, 1])[:, None]; a = np.degrees(np.abs(np.arctan2(c[:, 0], c[:, 1])))
    side = np.stack([sx, np.full(len(c), .05), np.where(a < 60, -.75, -.35)], 1); back = np.stack([c[:, 0] * 1.4, 0 * sx, np.full(len(c), -1.0)], 1); go = side * (1 - behind) + back * behind; go -= n * (go * n).sum(1, keepdims=True); go /= np.linalg.norm(go, axis=1, keepdims=True) + 1e-9
    before = (a > 48) & (a < 100) & (rng.random(len(c)) < front); push = np.stack([sx * spread * (1 - behind[:, 0]) + c[:, 0] * 2.2 * behind[:, 0], 0 * sx, np.where(before, ahead, -3.0)], 1); return go + n * up, push


def loose(g, length, r, size=.13, part=0.0, front=.55, nodes=20, seed=1, spread=1.6, gap=.013):
    """Braids or twists from all over the head."""
    H = Hair(g); c = grid(g, size); p, n = on(g, c, r * .8); go, push = combed(g, c, n, part, front, spread, seed=seed); rng = np.random.default_rng(seed); L = length * (1 + rng.uniform(-.03, .03, len(c))) + (p[:, 1] - scalp.CENTRE[g][1]) * .55; X = hang(g, p, go, L, r, nodes, push, gap, seed=seed); return H, X, c


def boxes(g, c):
    """The squares scalp shows between free braids."""
    s = scalp.scalp(g); from scipy.spatial import cKDTree
    p, _ = on(g, c); d = np.sort(cKDTree(p).query(s.q, k=3)[0], 1); return scalp.partings(g, 0, 2 * d[:, 0] / (d[:, 0] + d[:, 1] + 1e-9), width=.10)


@make(F)
def knotless(g): H, X, c = loose(g, .50, .0046); tube(H, X, .0046, 'plait', .0126, 4, swing=SWING(20)); return H, boxes(g, c)


@make(F)
def knotless_bob(g): H, X, c = loose(g, .235, .0048, front=.35, nodes=14); tube(H, X, .0048, 'plait', .0128, 4, swing=SWING(14) * .4); return H, boxes(g, c)


@make(F)
def twists_long(g): H, X, c = loose(g, .47, .0060, .145, seed=4); tube(H, X, .0060, 'fluff', .024, 5, swing=SWING(20)); return H, boxes(g, c)


@make(F)
def twists_mini(g): H, X, c = loose(g, .22, .0052, .135, front=.3, nodes=14, seed=5); tube(H, X, .0052, 'fluff', .018, 5, swing=SWING(14) * .4); return H, boxes(g, c)


@make(F)
def boho(g):
    """Long thin braids with loose curls let out along them."""
    H, X, c = loose(g, .50, .0043, .135, nodes=22, seed=8); tube(H, X, .0043, 'plait', .0120, 4, swing=SWING(22)); rng = np.random.default_rng(3); k = rng.choice(len(X), 26, replace=False); Q = X[k][:, 8:21] + rng.normal(size=(26, 1, 3)) * .006; o = Q - scalp.CENTRE[g]; o[..., 1] = 0; o /= np.linalg.norm(o, axis=2, keepdims=True); cards(H, Q + o * .006, .026, 'curls', np.broadcast_to(SWING(22)[8:21], (26, 13)), reps=1.0); return H, boxes(g, c)


# ------------------------------------------------------------------ wigs
def wig(g, length, part=.30, size=.14, front=.5, nodes=16, seed=2, r=.0075, ahead=2.6, spread=1.2, up=.12):
    """Loose hair in locks from a parting."""
    H = Hair(g); c = grid(g, size); p, n = on(g, c, .004); go, push = combed(g, c, n, part, front, spread, ahead, up, seed); rng = np.random.default_rng(seed); L = length * (1 + rng.uniform(-.04, .04, len(c))) + (p[:, 1] - scalp.CENTRE[g][1]) * .6; X = hang(g, p, go, L, r, nodes, push, seed=seed, stiff=.5); return H, X, c


@make(F)
def bone_straight(g): H, X, c = wig(g, .56, 0.0, nodes=20, r=.0062); cards(H, X, .044, 'strands', SWING(20)); shells(H, lambda c, p, d: np.full(len(p), .010), 2, 20, 'strands', .12, base=.004); return H, scalp.cropped(g, low=1.0)


@make(F)
def body_wave(g): H, X, c = wig(g, .42, .32, nodes=18, r=.0085); cards(H, X, .052, 'waves', SWING(18), bow=.35); shells(H, lambda c, p, d: np.full(len(p), .012), 2, 20, 'strands', .12, base=.004); return H, scalp.cropped(g, low=1.0)


@make(F)
def bob(g): H, X, c = wig(g, .185, .30, nodes=12, front=.4, r=.0070); cards(H, X, .044, 'strands', SWING(12) * .25); shells(H, lambda c, p, d: np.full(len(p), .010), 2, 20, 'strands', .12, base=.004); return H, scalp.cropped(g, low=1.0)


@make(F)
def curly_wig(g): H, X, c = wig(g, .30, .25, nodes=14, r=.0105, spread=2.4); cards(H, X, .064, 'curls', SWING(14) * .8, bow=.45); shells(H, lambda c, p, d: np.full(len(p), .022), 4, 22, 'coil', .11, base=.004); return H, scalp.cropped(g, low=1.0)


@make(F)
def fringe_bob(g):
    """A bob with a straight fringe above the eyes."""
    H, X, c = wig(g, .175, .0, nodes=12, front=.45, r=.0070); keep = ~((c[:, 1] > .24) & (np.abs(c[:, 0]) < .34)); cards(H, X[keep], .044, 'strands', SWING(12) * .25); x = np.linspace(-.30, .30, 13); a = np.stack([x, np.full(13, .20)], 1); b = np.stack([x * 1.22, np.full(13, .66) - .16 * np.abs(x)], 1); _, P, N = rows(g, a, b, 0, 9, .010)
    P = P + N * (.004 * np.linspace(0, 1, 9) ** 2)[None, :, None]; cards(H, P, .036, 'strands', taper=.95); cards(H, P[:-1] * .5 + P[1:] * .5 - N[:-1] * .003, .036, 'strands', taper=.95); shells(H, lambda c, p, d: np.full(len(p), .010), 2, 20, 'strands', .12, base=.004); return H, scalp.cropped(g)


@make(F)
def pixie(g):
    """Short curls laid over the head."""
    H = Hair(g); c = grid(g, .125); p, n = on(g, c, .003); go, push = combed(g, c, n, .30, .8, .8, 2.0, .10, 5); front = c[:, 1] > .28; go[front] += [0, 0, .9]; X = hang(g, p, go, np.where(c[:, 1] < -.35, .045, .075), .0065, 8, push * .5, seed=5, stiff=.6, wall=(.055, -.1, .012, .04)); cards(H, X, .044, 'curls', bow=.4); shells(H, lambda c, p, d: np.full(len(p), .012), 3, 24, 'coil', .09, base=.002); return H, scalp.cropped(g)


@make(F)
def half_up(g):
    """Straight hair with the top part tied in a knot."""
    H, X, c = wig(g, .46, .0, nodes=18, r=.0062, front=.45); top = np.array([0, .10]); near = np.hypot(c[:, 0], c[:, 1] - .16) < .42; cards(H, X[~near], .044, 'strands', SWING(18)); a = np.radians(np.linspace(-180, 180, 23)[:-1]); s = np.stack([np.sin(a) * .40, .16 + np.cos(a) * .44], 1); s[:, 1] = np.minimum(s[:, 1], rim(g, [0], .004)[0, 1] - .02 * np.abs(s[:, 0])); _, P, N = rows(g, s, np.repeat(top[None], 22, 0) + np.stack([np.sin(a), np.cos(a)], 1) * .03, 0, 9, .006); cards(H, P, .036, 'strands', taper=1.0); q, m = on(g, top[None], .010); knot(H, q[0], m[0], .031, .0135, 'twist'); shells(H, lambda c, p, d: np.full(len(p), .008), 2, 20, 'strands', .12, base=.003); return H, scalp.cropped(g)


# ------------------------------------------------------------------ gelled back, buns and puffs
def frame(n):
    n = np.asarray(n, float) / np.linalg.norm(n); a = np.cross(n, [1, 0, 0]); a /= np.linalg.norm(a); return a, np.cross(n, a), n


def knot(H, at, n, R, r, tile, turns=2.3, pitch=.06, lift=.55):
    """A coil of hair wound round a point: a bun."""
    a, b, n = frame(n); t = np.linspace(0, 1, 40); w = t * turns * 2 * np.pi; rad = R * (1 - .72 * t); P = np.asarray(at) + (np.cos(w) * rad)[:, None] * a + (np.sin(w) * rad)[:, None] * b + (R * lift * 1.6 * t ** .8)[:, None] * n; tube(H, P[None], r, tile, pitch, 7, end=.7); ball(H, np.asarray(at) + n * R * .25, R * .8, tile, solid=True, res=8, turn=np.stack([a, n, b])); return H


def band(H, at, n, R, r=.0045, second=1.0):
    """An elastic or a scrunchie."""
    a, b, n = frame(n); w = np.linspace(0, 2 * np.pi, 21); P = np.asarray(at) + np.cos(w)[:, None] * a * R + np.sin(w)[:, None] * b * R; tube(H, P[None], r, 'loc', .03, 6, second=second, end=1.0); return H


def tail(H, at, n, count, length, width, tile, r, nodes=20, seed=3, comb=(0, 0, -3.0), root=.011, bow=.3):
    """A ponytail: locks bound at one point."""
    a, b, n = frame(n); rng = np.random.default_rng(seed); w = rng.random(count) * 2 * np.pi; q = np.sqrt(rng.random(count)) * root; o = np.cos(w)[:, None] * a + np.sin(w)[:, None] * b; S = np.asarray(at) + o * q[:, None]; X = hang(H.g, S, n + o * .45, length * rng.uniform(.94, 1.03, count), r, nodes, np.broadcast_to(np.asarray(comb, float), (count, 3)), seed=seed, stiff=.5); cards(H, X, width * (.35 + .65 * smooth(0, .22, np.linspace(0, 1, nodes)))[None], tile, SWING(nodes), bow=bow); return X


def crown(g, c, lift): p, n = on(g, np.array([c], float), lift); return p[0], n[0]


@make(F)
def gel_pony(g):
    """Packing gel with a long straight ponytail."""
    H = Hair(g); tie = (0, -.16); p, n = crown(g, tie, .012); d = n + [0, .15, -.35]; band(H, p, d, .015, .006, 0.0); tail(H, p, d, 40, .56, .036, 'strands', .0065, 22); return H, scalp.slick(g, tie)


@make(F)
def gel_curly(g):
    """Packing gel with a full curly ponytail."""
    H = Hair(g); tie = (0, -.12); p, n = crown(g, tie, .012); d = n + [0, .2, -.3]; band(H, p, d, .016, .006, 0.0); tail(H, p, d, 40, .30, .060, 'curls', .0105, 14, bow=.5, root=.022); ball(H, p + d / np.linalg.norm(d) * .035, (.050, .042, .050), 'curls', 3, 12, .11); return H, scalp.slick(g, tie)


@make(F)
def gel_bun(g): H = Hair(g); tie = (0, .02); p, n = crown(g, tie, .004); knot(H, p, n, .034, .0145, 'twist'); return H, scalp.slick(g, tie)


@make(F)
def low_bun(g): H = Hair(g); tie = (0, -.62); p, n = crown(g, tie, .006); knot(H, p, n + [0, -.1, -.3], .032, .014, 'twist'); return H, scalp.slick(g, tie)


@make(F)
def braided_bun(g):
    """All-back rows gathered into a thick plaited bun high on the head."""
    H = Hair(g); t = np.linspace(-180, 180, 15)[:-1] + 13; s = rim(g, t, .003); top = np.array([0, -.02]); e = top + np.stack([np.sin(np.radians(t)), np.cos(np.radians(t))], 1) * .10; c, P, N = rows(g, s, e, .05, 22); plaits(H, P, N, .0062); p, n = crown(g, top, .006); knot(H, p, n, .036, .0135, 'plait', 2.4, .034); return H, scalp.partings(g, 0, across(g, [dense(q) for q in P]))


@make(F)
def high_puff(g):
    H = Hair(g); tie = (0, -.02); p, n = crown(g, tie, .002); band(H, p + n * .003, n, .036, .007); ball(H, p + n * .040, (.082, .062, .080), 'coil', 7, 16, .075, .07, 3); return H, scalp.slick(g, tie)


@make(F)
def two_puffs(g):
    H = Hair(g); ties = [(.34, .02), (-.34, .02)]
    for k, t in enumerate(ties): p, n = crown(g, t, .002); band(H, p + n * .003, n, .027, .0055); ball(H, p + n * .032, (.054, .050, .054), 'coil', 6, 14, .070, .07, 5 + k)
    return H, scalp.slick(g, ties, part=0.0)


@make(F)
def flat_twists(g):
    """Flat twists running back into two low puffs."""
    H = Hair(g); t = np.array([-62, -44, -27, -9, 9, 27, 44, 62]); s = rim(g, t, .003); sx = np.sign(t); e = np.stack([sx * .20 + (np.abs(t) - 35) / 35 * .05 * sx, np.full(8, -.56)], 1); c, P, N = rows(g, s, e, sx * .05, 26); plaits(H, P, N, .0085, 'fluff', .030)
    for x in (.21, -.21): p, n = crown(g, (x, -.60), .010); band(H, p, n + [0, -.2, 0], .018, .0050); ball(H, p + n * .030, (.040, .036, .036), 'coil', 5, 12, .070, .07, 8)
    return H, scalp.partings(g, 0, across(g, [dense(p) for p in P]))


@make(F)
def bald_braids(g):
    """Three or four big straight-back rows with wide clean partings, ending in long jumbo braids."""
    H = Hair(g); c, P, N = back_rows(g, 4, 56, bend=.10); plaits(H, P, N, .0115, pitch=.024); tails(H, P, .52, .0095, pitch=.024, nodes=22, sides=6, comb=(0, 0, -1.5)); return H, scalp.partings(g, 0, across(g, [dense(p) for p in P]), width=.26)


@make(F, M)
def locs_long(g):
    H, X, c = loose(g, .36 if g == F else .22, .0060, .145, seed=11, nodes=18); r = .0060 * (1 + .22 * np.sin(np.linspace(0, 40, 18))[None] * np.random.default_rng(1).uniform(.4, 1, (len(X), 1))); tube(H, X, r, 'loc', .05, 5, swing=SWING(18)); return H, boxes(g, c)


@make(F)
def waves_bob(g): H, X, c = wig(g, .25, .28, nodes=14, front=.55, r=.0080); cards(H, X, .050, 'waves', SWING(14) * .5, bow=.35); shells(H, lambda c, p, d: np.full(len(p), .012), 2, 20, 'strands', .12, base=.004); return H, scalp.cropped(g)


# ------------------------------------------------------------------ natural hair
@make(F)
def afro(g):
    H = Hair(g); shells(H, lambda c, p, d: .058 * smooth(-.03, .05, d) * (1 + .10 * noise(p, 38, 4)), 7, 30); return H, scalp.cropped(g, low=1.0)


@make(F, M)
def low_cut(g): H = Hair(g); shells(H, lambda c, p, d: np.full(len(p), .0035), 3, 34, scale=.05); return H, scalp.cropped(g, low=.95)


# ------------------------------------------------------------------ the barber's work
def top_of(g, p, lo, hi): return smooth(lo, hi, p[:, 1] - scalp.CENTRE[g][1])


@make(M)
def fade(g): H = Hair(g); shells(H, lambda c, p, d: .008 * top_of(g, p, .030, .062), 4, 34, scale=.05); return H, scalp.cropped(g, (.004, .050))


@make(M)
def taper(g): H = Hair(g); shells(H, lambda c, p, d: .004 + .017 * top_of(g, p, .012, .060) * smooth(0, .02, d), 5, 32, scale=.060); return H, scalp.cropped(g, (-.030, .012))


@make(M)
def afro_men(g): H = Hair(g); shells(H, lambda c, p, d: .037 * smooth(-.02, .035, d) * (.75 + .25 * top_of(g, p, -.02, .05)) * (1 + .10 * noise(p, 40, 4)), 7, 30); return H, scalp.cropped(g)


@make(M)
def waves(g): H = Hair(g); shells(H, lambda c, p, d: np.full(len(p), .0016), 1, 30, scale=.05); return H, scalp.cropped(g, (-.012, .030), waves=True)


@make(M)
def sponge(g):
    """Sponge twists on top, faded sides."""
    H = Hair(g); c = grid(g, .066); p, n = on(g, c, .001); t = top_of(g, p, .020, .042) > .5; p, n = p[t], n[t]; rng = np.random.default_rng(5); d = n + rng.normal(size=n.shape) * .30 + [0, .15, 0]; d /= np.linalg.norm(d, axis=1, keepdims=True); L = rng.uniform(.013, .021, len(p)) * top_of(g, p, .010, .055); f = np.array([0, .45, .85, 1.0]); X = p[:, None] + d[:, None] * (L[:, None] * f)[..., None] + rng.normal(size=(len(p), 1, 3)) * .003 * f[None, :, None]; tube(H, X, np.array([.0036, .0034, .0028, .0010]) * np.ones((len(p), 1)), 'twist', .010, 4, end=1.0); shells(H, lambda c, p, d: .007 * top_of(g, p, .022, .050), 3, 32, scale=.05); return H, scalp.cropped(g, (.002, .042))


@make(M)
def curls_top(g):
    """Loose curls on top with a burst fade."""
    H = Hair(g); shells(H, lambda c, p, d: .024 * top_of(g, p, .014, .055) * smooth(0, .02, d), 5, 32, 'curls', .10); return H, scalp.cropped(g, (.000, .040))


@make(M)
def short_locs(g):
    H, X, c = loose(g, .095, .0052, .125, front=.8, nodes=9, seed=12, spread=2.5); tube(H, X, .0052, 'loc', .045, 5, swing=SWING(9) * .25); return H, boxes(g, c)


@make(M)
def box_braids(g): H, X, c = loose(g, .15, .0045, .128, front=.7, nodes=11, seed=14, spread=1.8); tube(H, X, .0045, 'plait', .0125, 4, swing=SWING(11) * .4); return H, boxes(g, c)


@make(M)
def receding(g): return Hair(g), scalp.receding(g)


@make(M, F)
def flat(g): return Hair(g), scalp.cropped(g)  # under caps, scarves and hoods
