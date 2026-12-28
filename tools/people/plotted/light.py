"""The light heads for the game: one net of about 6,000 triangles shared by all the plotted faces, so that every point of one face has its partner on the others.
Faces can then be mixed, one blink and one jaw serve everybody, and all skins lie on the same picture. Run with PLOT set; writes light.npz and her_*.png there."""
import os; os.environ['FACE'] = os.environ['PLOT'] + '/f/reference'
import scipy.ndimage as nd; from common import *; from strands import wisps, tube; from PIL import Image; from scipy.interpolate import RBFInterpolator as RBF, RegularGridInterpolator as RG; from scipy.spatial import Delaunay, cKDTree; from matplotlib.path import Path
NAMES = ['oval_classic', 'heart_shaped', 'sleek_almond', 'soft_round', 'reference']; END = np.pi * K; LOW = -126.0; R = 12.0; SIZE = int(os.environ.get('ATLAS', 1024))
UP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]; DOWN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
cyl = lambda p: np.stack([np.arctan2(p[..., 0], p[..., 2] - AXV(p[..., 1])) * K, p[..., 1]], -1)


class Face:
    def __init__(s, name):
        s.name = name; s.P = np.load(f'{ROOT}f/{name}/face3d.npz'); S = np.load(f'{ROOT}f/{name}/surf.npz'); s.rad = RG((S['gu'], S['gv']), S['r'], bounds_error=False, fill_value=None); s.balls = {1: S['BL'], -1: S['BR']}; X = s.P['X']; s.C = cyl(X); s.L = (s.C[UP] + s.C[DOWN]) / 2
        M = np.load(f'{ROOT}f/{name}/mesh.npz'); s.rim3 = {1: M['V'][M['rims'][0]], -1: M['V'][M['rims'][1]]}; s.rim2 = {1: M['U'][M['rims'][0]], -1: M['U'][M['rims'][1]]}
    def at(s, q, sink=0.): r = s.rad(np.stack([np.clip(q[:, 0], -END, END), np.clip(q[:, 1], -171, 98.9)], 1)) - sink; return np.stack([r * np.sin(q[:, 0] / K), q[:, 1], AXV(q[:, 1]) + r * np.cos(q[:, 0] / K)], 1)


F = [Face(n) for n in NAMES]; ref = F[4]; far = np.array([(u, v) for v in (99, 80, 45, 0, -45, -90, -126, -150) for u in (-245, -190, -140, 140, 190, 245)] + [(u, v) for v in (99, -126, -150) for u in (-90, -45, 0, 45, 90)], float)
use = [i for i in range(468)]; WARP = [RBF(np.r_[ref.C[use], far], np.r_[f.C[use] - ref.C[use], 0 * far], neighbors=60, smoothing=.02) for f in F]
def move(k, q): return q + (WARP[k](q) if k < 4 else 0)


# ---- the net, drawn on the first woman's unrolled skin
def ring_(q, o): t = np.roll(q, -1, 0) - np.roll(q, 1, 0); n = np.stack([t[:, 1], -t[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign((n * (q - q.mean(0))).sum(1).mean()); return q + n * o
def even(q, n, closed=True): q = np.r_[q, q[:1]] if closed else q; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; t = np.linspace(0, L[-1], n, endpoint=not closed); return np.stack([np.interp(t, L, q[:, k]) for k in (0, 1)], 1)
NR, NL = 36, 25; step = len(ref.rim2[1]) // 1; pick = np.round(np.linspace(0, step, NR, endpoint=False)).astype(int); rim = {s: ref.rim2[s][pick] for s in (1, -1)}; line = even(ref.L, NL, False); LO2 = spline(ref.C[LO], 6); out = even(LO2, 46)
half = lambda up: np.stack([line[1:-1, 0], line[1:-1, 1] + np.array([(lambda y: (max(y) if up else min(y)) - v)(np.interp(u, *(lambda a: a[np.argsort(a[:, 0])].T)(LO2[(LO2[:, 1] > np.interp(LO2[:, 0], line[:, 0], line[:, 1])) == up]))[None]) for u, v in line[1:-1]]) * .5], 1)
nets = [rim[1], rim[-1], *(even(ring_(ref.rim2[s], o), n) for s in (1, -1) for o, n in ((.9, 36), (2.2, 32), (4.2, 28))), line, line[1:-1] + [0, 1.1], line[1:-1] - [0, 1.1], half(True), half(False), out, even(ring_(LO2, 2.2), 40)]
neck = np.stack([np.linspace(-END, END, 45), np.full(45, LOW)], 1); seam = np.linspace(LOW, 98.5, 24)[1:]; hard = np.concatenate(nets); base = np.concatenate([hard, neck, np.stack([np.full(23, -END), seam], 1), np.stack([np.full(23, END), seam], 1)])
nose = ref.C[[1, 2, 4, 5, 98, 327, 48, 278, 64, 294, 129, 358, 97, 326]]; crown = np.concatenate([np.stack([np.linspace(-END, END, n + 1)[:-1] + END / n * (k % 2), np.full(n, v)], 1) for k, (v, n) in enumerate(((84.5, 20), (90.5, 16), (95.2, 12)))]); feat = np.r_[hard, ref.C[[70, 63, 105, 66, 107, 336, 296, 334, 293, 300, 152, 199]]]; pts = [base, crown[np.abs(crown[:, 0]) < END - 8]]
for st, lo, hi in ((1.9, -1, 0), (3.0, 0, 9), (5.2, 9, 26), (9., 26, 62), (15., 62, 999)):
    a, b = np.meshgrid(np.arange(-END, END + st, st), np.arange(LOW + 4, 80 if st > 8 else 98.6, st * .92)); a[::2] += st / 2; q = np.stack([a, b], -1).reshape(-1, 2); dn = cKDTree(nose).query(q)[0]; d = cKDTree(feat).query(q)[0]; ok = (dn < 9.5) if lo < 0 else (d >= lo) & (d < hi) & (dn >= 9.5); q = q[ok & (np.abs(q[:, 0]) < END - st * .4)]
    ins = np.any([Path(ring_(ref.rim2[s], 4.4)).contains_points(q) for s in (1, -1)], 0) | Path(ring_(LO2, 2.4)).contains_points(q); q = q[~ins]; q = q[cKDTree(np.concatenate(pts)).query(q)[0] > st * .62]; pts.append(q)
U = np.concatenate(pts); T = Delaunay(U).simplices; c = U[T].mean(1); T = T[~np.any([Path(rim[s]).contains_points(c) for s in (1, -1)], 0)]; e1, e2 = U[T[:, 1]] - U[T[:, 0]], U[T[:, 2]] - U[T[:, 0]]; T = T[np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) > 1e-3]
l0 = sum(map(len, nets[:8])); mid = np.arange(l0 + 1, l0 + NL - 1); assert np.allclose(U[l0:l0 + NL], line); low_copy = np.arange(len(U), len(U) + len(mid)); U = np.r_[U, U[mid]]; c = U[T].mean(1); below = (c[:, 1] < np.interp(c[:, 0], line[:, 0], line[:, 1])) & (np.abs(c[:, 0]) < line[-1, 0]); re = np.arange(len(U)); re[mid] = low_copy; T[below] = re[T[below]]
lower = np.zeros(len(U), bool); lower[low_copy] = True; i_line = np.r_[l0, mid, l0 + NL - 1]; i_low = np.r_[l0, low_copy, l0 + NL - 1]; i_rim = {1: np.arange(NR), -1: np.arange(NR, 2 * NR)}; i_neck = np.arange(len(hard), len(hard) + 45)
top = len(U); cap = np.where(U[:, 1] > 98.4)[0]; cap = cap[np.argsort(U[cap, 0])]; U = np.r_[U, [[0, 99.]]]; lower = np.r_[lower, False]; T = np.r_[T, [[cap[i], cap[i + 1], top] for i in range(len(cap) - 1)]]
# the wet edge of the lids, turned in towards the eyeball
nU = len(U); inner = {s: np.arange(NR) + nU + (0 if s > 0 else NR) for s in (1, -1)}; U = np.r_[U, U[i_rim[1]], U[i_rim[-1]]]; lower = np.r_[lower, np.zeros(2 * NR, bool)]; T = np.r_[T, np.concatenate([[[a, b, d], [a, d, c_]] for s in (1, -1) for a, b, c_, d in zip(i_rim[s], np.roll(i_rim[s], -1), inner[s], np.roll(inner[s], -1))])]
def surface(k):
    f = F[k]; q = move(k, U); X = f.at(q)
    for s in (1, -1): X[i_rim[s]] = f.rim3[s][pick]; c = f.balls[s]; d = c - X[i_rim[s]]; X[inner[s]] = X[i_rim[s]] + d / np.linalg.norm(d, axis=1, keepdims=True) * 1.7
    X[top] = [0, 100.2, -76]; return X
P = np.stack([surface(k) for k in range(5)])
# turn every triangle outwards
def outward(X, T, o): n = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); b = (n * (X[T].mean(1) - o(X[T].mean(1)))).sum(1) < 0; T = T.copy(); T[b] = T[b][:, ::-1]; return T
lid = np.isin(T, np.r_[inner[1], inner[-1]]).any(1); ax = lambda m: np.stack([0 * m[:, 0], m[:, 1] * .999, AXV(m[:, 1])], 1); T[~lid] = outward(P[4], T[~lid], ax); T[T == top] = top
m = P[4][T[lid]].mean(1); ctr = np.where(m[:, :1] > 0, F[4].balls[1][None], F[4].balls[-1][None]); T[lid] = outward(P[4], T[lid], lambda q: 2 * q - (ctr + [0, 0, 6]))

# ---- ears: the traced ear with few points
def small_ear():
    import types, sys; b = types.ModuleType('bpy'); sys.modules.setdefault('bpy', b); import parts; W, Fe, uv = parts.ear(); n, m = 120, 26; ri = np.array([0, 2, 5, 8, 12, 16, 20, 25]); aj = np.arange(0, n, 5); g = (ri[:, None] * n + aj[None]).ravel(); k = m * n + 1; idx = np.r_[g, m * n, k + aj, k + n + aj]; a, r = len(aj), len(ri); F2 = []
    for i in range(r - 1): F2 += [f for j in range(a) for q in [(i * a + j, i * a + (j + 1) % a, (i + 1) * a + (j + 1) % a, (i + 1) * a + j)] for f in ([q[0], q[1], q[2]], [q[0], q[2], q[3]])]
    o = r * a; F2 += [[(r - 1) * a + j, (r - 1) * a + (j + 1) % a, o] for j in range(a)]; F2 += [f for o0, o1 in ((0, o + 1), (o + 1, o + 1 + a)) for j in range(a) for q in [(o0 + j, o1 + j, o1 + (j + 1) % a, o0 + (j + 1) % a)] for f in ([q[0], q[1], q[2]], [q[0], q[2], q[3]])]; V = W[idx]; F2 = np.array(F2); nn = np.cross(V[F2[:, 1]] - V[F2[:, 0]], V[F2[:, 2]] - V[F2[:, 0]]); f0 = np.arange(len(F2)) < (r - 1) * a * 2 + a; F2 = F2 if nn[f0][:, 0].sum() > 0 else F2[:, ::-1]; return V, F2, uv[idx]
EV, EF, EU = small_ear(); nh = len(U); X_, T_ = [], [T]
for s in (1, -1): X_.append(EV * [s, 1, 1]); T_.append((EF if s > 0 else EF[:, ::-1]) + nh + (0 if s > 0 else len(EV)))
# each face carries its ears where its own head is widest
def ear_shift(k): q = np.array([[104., -14.], [104., 0.], [104., -30.]]); return (F[k].at(q)[:, 0] - ref.at(q)[:, 0]).mean()
P = np.stack([np.r_[P[k], X_[0] + [ear_shift(k), 0, 0], X_[1] - [ear_shift(k), 0, 0]] for k in range(5)]); T = np.concatenate(T_); is_ear = np.r_[np.zeros(nh, bool), np.ones(2 * len(EV), bool)]; U = np.r_[U, np.full((2 * len(EV), 2), np.nan)]; lower = np.r_[lower, np.zeros(2 * len(EV), bool)]

# ---- the picture all skins share: the front of the face gets most of it
gu = np.linspace(0, END, 2000); wu = .16 + .84 * sm(118, 60, gu); Gu = np.r_[0, np.cumsum((wu[1:] + wu[:-1]) / 2 * np.diff(gu))]; Gu /= Gu[-1]; gv = np.linspace(-150, 100, 2000); wv = .30 + .70 * sm(-124, -110, gv) * sm(98, 88, gv); Gv = np.r_[0, np.cumsum((wv[1:] + wv[:-1]) / 2 * np.diff(gv))]; Gv /= Gv[-1]; WIDE = .86
def atlas(q): return np.stack([WIDE / 2 * (1 + np.sign(q[:, 0]) * np.interp(np.abs(q[:, 0]), gu, Gu)), 1 - np.interp(q[:, 1], gv, Gv)], 1)
A = np.zeros((len(U), 2)); A[~is_ear] = atlas(U[~is_ear]); E0, E1 = EU.min(0), EU.max(0); ea = (EU - E0) / (E1 - E0); ea = np.stack([WIDE + .012 + ea[:, 0] * (1 - WIDE - .020), .01 + (1 - ea[:, 1]) * .24], 1); A[is_ear] = np.r_[ea, ea]
print('net', len(U), 'points', len(T), 'triangles; front', round(SIZE * WIDE / 2 * Gu[np.searchsorted(gu, 60)] / 60, 2), 'px/mm')
yy, xx = np.mgrid[0:SIZE, 0:SIZE]; sx = ((xx + .5) / SIZE - WIDE / 2) / (WIDE / 2); PU = np.sign(sx) * np.interp(np.abs(np.clip(sx, -1, 1)), Gu, gu); PV = np.interp(1 - (yy + .5) / SIZE, Gv, gv); strip = xx / SIZE > WIDE + .004
srgb = lambda c: np.clip(c, 0, 1)**(1 / 2.2); small = slice(None, None, 8)
def sample(im, u, v): H, W = im.shape[:2]; x = (u + END) / (2 * END) * W - .5; y = (99 - v) / 271 * H - .5; return np.stack([nd.map_coordinates(im[..., c], [y, x], order=1, mode='nearest') for c in range(im.shape[2])], -1)
tones = []; ear0 = np.load(ROOT + 'ear.npy')
for k, f in enumerate(F):
    q = np.stack([PU[small, small], PV[small, small]], -1); d = (move(k, q.reshape(-1, 2)) - q.reshape(-1, 2)).reshape(*q.shape[:2], 2); zoom = lambda a: nd.zoom(a, 8, order=1, mode='nearest', grid_mode=True); u, v = PU + zoom(d[..., 0]), PV + zoom(d[..., 1]); im = (np.asarray(Image.open(f'{ROOT}f/{f.name}/bald.png'), float) / 255)**2.2; C = sample(im, u, v); face = (np.abs(PU) < 58) & (PV > -60) & (PV < 45); L = C @ [.3, .59, .11]; tone = np.median(C[face & (L > np.percentile(L[face], 25))], 0); tones.append(tone)
    t = np.load(f'{ROOT}f/{f.name}/tone.npz')['ear']; C = C / tone; l_ = np.maximum(C @ [.3, .59, .11], 1e-3); C = l_[..., None] * (C / l_[..., None] * (1 - sm(1.0, 1.4, l_)[..., None]) + sm(1.0, 1.4, l_)[..., None]); hair_ = sm(16, 40, np.abs(PU)) * sm(-34, -18, PV - np.interp(np.abs(PU), [0, 25, 48, 66, 82, 92, 100, 112], [76, 74, 66, 52, 32, 16, 6, 0])); C = C * (np.where(l_ > 1.35, 1.35 + .75 * np.tanh((l_ - 1.35) / .75), l_) / l_)[..., None] ; lift = (np.maximum(.88 / l_, 1) - 1) * hair_; C = C * (1 + lift)[..., None]; w_ = nd.gaussian_filter(sm(.04, .30, lift), 5)[..., None]; C = C * (1 - w_) + (C @ [.3, .59, .11])[..., None] * w_;  # what was stray hair there is skin now, of no other colour
    n0 = sm(-96, -122, PV)[..., None]; C = C * (1 - n0) + n0; ex = np.clip((xx / SIZE - WIDE - .012) / (1 - WIDE - .020), 0, 1); ey = np.clip(((yy + .5) / SIZE - .01) / .24, 0, 1); eu, ev = E0[0] + ex * (E1[0] - E0[0]), E1[1] - ey * (E1[1] - E0[1]); e = np.stack([nd.map_coordinates(ear0[..., c], [(1 - ev) * 1449, eu * 1288], order=1, mode='nearest') for c in range(3)], -1) * (t / tone); C[strip] = np.where((yy / SIZE < .27)[strip][:, None], e[strip], 1.)
    Image.fromarray((np.clip(np.sqrt(np.clip(C, 0, None) / 2.4), 0, 1) * 255).round().astype('uint8')).save(f'{ROOT}her_{k}.png')  # how much lighter or darker than her skin, root of a 2.4th
    print(f.name, 'skin', (srgb(tone) * 255).round())
# what they share: fine relief, where the lips are, and the baby hairs along the hairline
b = np.asarray(Image.open(ROOT + 'f/reference/bump.png'), float)[..., None] / 255; h = sample(b, PU, PV)[..., 0]; hl = np.load(ROOT + 'hairline.npy'); a = sample(hl[..., :1], PU, PV)[..., 0]; seen = sample(hl[..., 1:], PU, PV)[..., 0]; LINE = np.interp(np.abs(PU), [0, 25, 48, 66, 82, 92, 100, 112, 126, 146, 170, 250], [76, 74, 66, 52, 32, 16, 6, 0, -20, -40, -52, -56]); soft = sm(-6, 9, PV - LINE); kk = seen * sm(100, 88, np.abs(PU)); a = (soft * (1 - kk) + a * kk) * np.where(np.abs(PU) > 102, sm(48, 34, PV - LINE), sm(22, 12, PV - LINE)) ; a[strip] = 0
s2 = Path(LO2); big = 4; yy2, xx2 = np.mgrid[0:SIZE:1, 0:SIZE:1]; pol = atlas(LO2) * SIZE; from PIL import ImageDraw; m_ = Image.new('L', (SIZE * big, SIZE * big)); ImageDraw.Draw(m_).polygon([tuple(p) for p in pol * big], fill=255); lips = nd.gaussian_filter(np.asarray(m_.resize((SIZE, SIZE), Image.BOX), float) / 255, 1.1)
calm = sm(-104, -92, PV) * np.where(np.abs(PU) > 80, sm(-60, -40, PV), 1); h = np.where(strip, .5, .5 + (h - .5) * calm); a = a * np.where(PV < -62, 0, 1); g = lambda ax_: (np.roll(h, -1, ax_) - np.roll(h, 1, ax_)) * 2.6; n = np.stack([-g(1), -g(0), np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); Image.fromarray((np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, lips, a]) * 255).round().astype('uint8')).save(ROOT + 'her_form.png')
# age: folds and lines, laid along the plotted points
def fold(points, w, depth): q = spline(np.array(points, float), 14, False); d, i = cKDTree(q).query(np.stack([PU, PV], -1).reshape(-1, 2), distance_upper_bound=12); t = np.minimum(i, len(q) - 1) / (len(q) - 1); return (np.where(np.isfinite(d), -np.exp(-(np.minimum(d, 99) / w)**2), 0) * depth * sm(0, .18, t) * sm(1, .75, t)).reshape(PU.shape)
rc = ref.C; both = lambda pts, w, dp: fold(pts, w, dp) + fold([(-x, y) for x, y in pts], w, dp); H = np.zeros(PU.shape)
nw, mc = rc[294] + [3, 4], rc[291]; H += both([nw, (nw + mc) / 2 + [7, 1], mc + [8, 1], mc + [9, -9]], 1.7, 1.5) + both([mc + [2, -3], mc + [4, -11], mc + [3, -20]], 1.3, .8)
for y, dp in ((33, .55), (42, .65), (51, .5)): H += fold([(-42, y - 4), (-20, y + 1), (0, y - 1), (20, y + 1), (42, y - 4)], 1.1, dp)
for x in (5.5, -4.5): H += fold([(x, 12), (x * .8, 18), (x, 25)], .9, .7)
o = rc[263]
for dy, l in ((5, 11), (0, 13), (-5, 12)): H += both([o + [5, dy * .5], o + [5 + l * .6, dy], o + [5 + l, dy * 1.7]], .8, .55)
inn = rc[362]; H += both([inn + [1, -7], (inn + o) / 2 + [0, -13], o + [2, -8]], 1.4, .9)
for y in (-108, -114): H += fold([(-40, y + 5), (0, y), (40, y + 5)], 1.0, .6)
sh = np.clip(1 + H * .22, 0, 1); g = lambda ax_: (np.roll(H, -1, ax_) - np.roll(H, 1, ax_)) * 1.5; n = np.stack([-g(1), -g(0), np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); Image.fromarray((np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, sh, np.clip(-H, 0, 1)]) * 255).round().astype('uint8')).save(ROOT + 'her_age.png')

UPPER = {}
for s in (1, -1): r = P[4][i_rim[s]]; x = r[:, 0] * s; i, o = np.argmin(x), np.argmax(x); UPPER[s] = r[:, 1] >= r[i, 1] + (r[o, 1] - r[i, 1]) * (x - x[i]) / (x[o] - x[i])

# make-up on top of what they wear already: liner and wing, eye shadow, blush, light on the high points
mk = np.zeros((SIZE, SIZE, 4)); pq = np.stack([PU, PV], -1).reshape(-1, 2); G_ = lambda cx, cy, rx, ry, t=0.: (lambda x, y: np.exp(-((x * np.cos(t) + y * np.sin(t)) / rx)**2 - ((-x * np.sin(t) + y * np.cos(t)) / ry)**2))(np.abs(PU) - cx, PV - cy)
for s in (1, -1):
    r = rim[s]; x = r[:, 0] * s; i, o = np.argmin(x), np.argmax(x); ln = r[i, 1] + (r[o, 1] - r[i, 1]) * (x - x[i]) / (x[o] - x[i]); u = r[r[:, 1] >= ln - 1e-6]; u = u[np.argsort(u[:, 0] * s)]; wing = r[o] + np.array([[s * 1.5, .9], [s * 3.6, 2.2], [s * 5.6, 3.7]]); q = np.r_[u, wing]; q = spline(q, 8, False); d, j = cKDTree(q).query(pq, distance_upper_bound=16); t = np.minimum(j, len(q) - 1) / len(q); w = .35 + 1.0 * sm(.1, .62, t) * sm(1.02, .86, t); d = np.where(np.isfinite(d), d, 99); mk[..., 0] = np.maximum(mk[..., 0], (sm(1.25, .55, d / w)).reshape(PU.shape)); above = pq[:, 1] > np.interp(pq[:, 0] * s, u[:, 0] * s, u[:, 1]) - .3; near = sm(9.5, 2.5, d) * above * sm(x[i] - 1, x[i] + 6, pq[:, 0] * s) * sm(x[o] + 5, x[o] - 1, pq[:, 0] * s); mk[..., 1] = np.maximum(mk[..., 1], near.reshape(PU.shape))
mk[..., 2] = G_(50, -25, 19, 10, .45); mk[..., 3] = np.clip(G_(49, -16, 13, 4.5, .4) + G_(0, -18, 2.6, 13) + .7 * G_(0, -52, 4, 2.2), 0, 1); mk[strip] = 0; mk = np.stack([nd.gaussian_filter(mk[..., c], 1. if c else .5) for c in range(4)], -1); Image.fromarray((mk * 255).round().astype('uint8')).save(ROOT + 'her_makeup.png')

# ---- eyes, lashes, mouth and teeth for every face
def eye(k, rings, segs):
    a = np.radians(np.linspace(0, 74, rings + 1)[1:]); t = np.arange(segs) / segs * 2 * np.pi; d = np.r_[[[0, 0, 1.]], np.concatenate([np.stack([np.sin(x) * np.cos(t), np.sin(x) * np.sin(t), np.full(segs, np.cos(x))], 1) for x in a])]; uv = np.r_[[[.5, .5]], np.concatenate([np.stack([.5 + .5 * x / np.radians(60) * np.cos(t), .5 + .5 * x / np.radians(60) * np.sin(t)], 1) for x in a])]; d2 = d.copy(); d2[:, 2] += .05 * np.exp(-((np.arccos(np.clip(d[:, 2], -1, 1)) / .44)**4)); q = [[0, 1 + i, 1 + (i + 1) % segs] for i in range(segs)] + [w for j in range(rings - 1) for i in range(segs) for o in [1 + j * segs] for w in ([o + i, o + segs + i, o + segs + (i + 1) % segs], [o + i, o + segs + (i + 1) % segs, o + (i + 1) % segs])]; q = np.array(q); return np.r_[F[k].balls[1] + R * d2, F[k].balls[-1] + R * d2], np.r_[uv, uv], np.r_[q, q + len(d)]
def lash(k, shut=None):
    """Single lashes and the dark line at their roots. `shut`: how far each point of the rims goes when the eye closes."""
    V, TT, UVs, D, nb = [], [], [], [], 0
    for s in (1, -1):
        r = P[k][i_rim[s]]; g = shut[i_rim[s]] if shut is not None else 0 * r; x = r[:, 0] * s; i, o = np.argmin(x), np.argmax(x); ln = r[i, 1] + (r[o, 1] - r[i, 1]) * (x - x[i]) / (x[o] - x[i]); rg = np.random.default_rng(3)
        for low in (0, 1):
            m = ~UPPER[s] if low else UPPER[s]; q, gq = r[m], g[m]; j = np.argsort(q[:, 0] * s); q, gq = q[j], gq[j]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; n = 20 if low else 52; f = np.clip(np.linspace(.25 if low else .06, .985, n) + rg.normal(0, .004, n), 0, 1); at = lambda a: np.stack([np.interp(f * L[-1], L, a[:, c]) for c in range(3)], 1); root, dg = at(q), at(gq); a = np.linspace(0, 1, 5)
            if low: l = 2.6 * (.5 + .5 * f) * rg.uniform(.75, 1.1, n); d = np.stack([s * ((f - .45) * .9 + rg.normal(0, .08, n)), -.8 + 0 * f, .6 + 0 * f], 1); up = -.1 + 0 * f; w = .07
            else: l = 8.4 * (.48 + .52 * sm(.05, .75, f)) * rg.uniform(.85, 1.08, n); d = np.stack([s * ((f - .42) * 1.2 + rg.normal(0, .06, n)), -.05 + 0 * f, 1 + 0 * f], 1); up = .75 + 0 * f; w = .14
            d /= np.linalg.norm(d, axis=1, keepdims=True); C = root[:, None] + d[:, None] * (l[:, None] * (a - .2 * a**3))[..., None] + np.array([0, 1., 0]) * (l * up)[:, None, None] * (a**2.1)[None, :, None]; v, t, _ = wisps(C, w); y = np.tile(np.repeat(np.linspace(0, 1, 5), 2), n); V.append(v); TT.append(t + nb); UVs.append(np.stack([.5 - .55 * y, y], 1)); nb += len(v); turn = 0 if low else np.repeat((a**1.3)[None], n, 0)[..., None] * (l * 1.25)[:, None, None] * np.array([0, -1., 0]); D.append(np.repeat(dg[:, None] + turn, 2, 1).reshape(-1, 3) if not low else np.repeat(np.repeat(dg[:, None], 5, 1), 2, 1).reshape(-1, 3))
        m = UPPER[s]; q, gq = r[m], g[m]; j = np.argsort(q[:, 0] * s); q, gq = q[j], gq[j]; f = np.linspace(0, 1, len(q)); tip = q[-1] + np.array([s * np.linspace(.6, 2.6, 3), np.linspace(.2, 1.3, 3), -np.linspace(.4, 2.0, 3)]).T; c = np.r_[q, tip]; w = np.r_[.10 + .38 * sm(0, .45, f), [.36, .2, .03]]; v, t, _ = tube(c + [0, .02, .10], w, 4); V.append(v); TT.append(t + nb); UVs.append(np.tile([[.5, 0.]], (len(v), 1))); nb += len(v); D.append(np.repeat(np.r_[gq, np.repeat(gq[-1:], 3, 0)], 5, 0))
    return np.concatenate(V), np.concatenate(UVs), np.concatenate(TT), np.concatenate(D)
def mouth(k):
    u, l = P[k][i_line], P[k][i_low]; loop = np.r_[u, l[1:-1][::-1]]; n = len(loop); c = loop.mean(0); X = [loop, loop * [.98, 1, 1] - [0, 0, 5], c * [0, 1, 1] + (loop - c) * [.86, 1, .7] - [0, 0, 15], (c - [0, 0, 24])[None]]; q = np.array([w for r in range(2) for i in range(n) for a, b in [(r * n + i, r * n + (i + 1) % n)] for w in ([a, a + n, b + n], [a, b + n, b])] + [[2 * n + i, 3 * n, 2 * n + (i + 1) % n] for i in range(n)]); return np.concatenate(X), q, np.r_[np.tile(np.r_[np.zeros(len(u), bool), np.ones(len(l) - 2, bool)], 3), False]
def teeth(k):
    u = P[k][i_line]; w = u[-1, 0] * .80; g = np.array([4.25, 8.5, 11.75, 15.]) * w / 19.5; x = np.r_[-w, -g[::-1], 0, g, w]; z = np.interp(x, u[:, 0], u[:, 2]) - 4.5 - 7 * (x / w)**2 * .4; y = np.interp(x, u[:, 0], u[:, 1]); X = np.concatenate([np.stack([x * a, y + b, z - c], 1) for a, b, c in ((1, 5, 1.5), (1, 1.5, 0), (.99, -4.2, -.2), (.93, -4.4, 2.6), (.97, -4.6, 2.2), (.97, -9.5, 2.0))]); s = lambda a, b: [f for i in range(10) for f in ([a * 11 + i, b * 11 + i, b * 11 + i + 1], [a * 11 + i, b * 11 + i + 1, a * 11 + i + 1])]; return X, np.array(s(0, 1) + s(1, 2) + s(2, 3) + s(4, 5)), np.arange(66) >= 44

# ---- what moves
def blink(k):
    D = np.zeros_like(P[k])
    for s in (1, -1):
        c = F[k].balls[s]; r = P[k][i_rim[s]]; x = r[:, 0] * s; i, o = np.argmin(x), np.argmax(x); ln = r[i, 1] + (r[o, 1] - r[i, 1]) * (x - x[i]) / (x[o] - x[i]); up = UPPER[s]; j = np.argsort(r[~up][:, 0]); lx, ly = r[~up][j][:, 0], r[~up][j][:, 1]; ends = r[[i, o]]; lx, ly = (np.r_[lx, ends[:, 0]], np.r_[ly, ends[:, 1]]); j = np.argsort(lx); lx, ly = lx[j], ly[j]; q = np.arange(nU); X = P[k][q]; d2 = X - c; near = (np.hypot(d2[:, 0], d2[:, 1]) < 26) & (X[:, 2] > c[2] - 8); jj = q[near]; X = P[k][jj]; j = np.argsort(r[up][:, 0]); uy = np.interp(X[:, 0], r[up][j][:, 0], r[up][j][:, 1]); lo = np.interp(X[:, 0], lx, ly); inside = (X[:, 0] * s > x.min() - .3) & (X[:, 0] * s < x.max() + .3); side = np.where(X[:, 0] * s > x.max(), X[:, 0] * s - x.max(), np.maximum(x.min() - X[:, 0] * s, 0))
        w = np.clip(1 - np.clip(X[:, 1] - uy, 0, None) / 9.5, 0, 1)**1.25 * (X[:, 1] >= (uy + lo) / 2 - .02) * sm(6, 0, side); w[np.isin(jj, i_rim[s][up])] = 1; w[np.isin(jj, i_rim[s][~up])] = 0; close = lo + .22 * (uy - lo) * 0 + .35; y1 = X[:, 1] + (close - uy) * w; hh = np.hypot(X[:, 0] - c[0], y1 - c[1]); ball = c[2] + np.sqrt(np.clip((R + 1.0)**2 - hh**2, 9, None)); z1 = np.where(inside | (w > .3), np.maximum(X[:, 2], ball) * w + X[:, 2] * (1 - w), X[:, 2]); D[jj, 1] = y1 - X[:, 1]; D[jj, 2] = np.clip(z1 - X[:, 2], -4, 4); wl = np.clip(1 - np.clip(lo - X[:, 1], 0, None) / 6, 0, 1) * (X[:, 1] < (uy + lo) / 2) * sm(5, 0, side); D[jj, 1] += wl * .45
        D[inner[s]] = D[i_rim[s]]
    return D
HINGE = np.array([0, -16., -74.]); ANG = np.radians(9.)
def jaw(X, w): d = X - HINGE; r = np.stack([d[:, 0], d[:, 1] * np.cos(ANG) - d[:, 2] * np.sin(ANG), d[:, 1] * np.sin(ANG) + d[:, 2] * np.cos(ANG)], 1); return (r - d) * w[:, None]
def jaw_weight():
    q = U.copy(); q[is_ear] = [150, 0]; hw = line[-1, 0]; au = np.abs(q[:, 0]); d = q[:, 1] - np.interp(q[:, 0], line[:, 0], line[:, 1]); lowr = (d < -1e-6) | lower; lowr[i_line] = False; lowr[low_copy] = True; s = sm(hw * .74, hw * 1.10, au); mid_ = np.where(lowr, .90 + .10 * sm(0, -14, d), 0); edge = sm(15, -26, d) * sm(84, 40, au); return (mid_ * (1 - s) + edge * s) * sm(-125, -106, q[:, 1]) * sm(-1, 0, 0 * au + 1)
JW = jaw_weight(); BL = np.stack([blink(k) for k in range(5)]); TK = np.stack([jaw(P[k], JW) for k in range(5)])
part = {}
for name, f in (('eyes', lambda k: eye(k, 2, 8)), ('eye', lambda k: eye(k, 6, 18))): e = [f(k) for k in range(5)]; part[name] = dict(P=np.stack([x[0] for x in e]), uv=e[0][1], T=e[0][2], blink=0 * e[4][0], talk=0 * e[4][0])
e = [lash(k, BL[k]) for k in range(5)]; part['lash'] = dict(P=np.stack([x[0] for x in e]), uv=e[0][1], T=e[0][2], blink=e[4][3], talk=0 * e[4][0])
e = [mouth(k) for k in range(5)]; lw = e[4][2]; X = e[4][0]; n = len(i_line) * 2 - 2; ring_w = np.r_[JW[i_line], JW[i_low][1:-1][::-1]]; w = np.r_[ring_w, ring_w * .95, ring_w * .8, .4]; part['mouth'] = dict(P=np.stack([x[0] for x in e]), uv=np.zeros((len(X), 2)), T=e[0][1], blink=0 * X, talk=jaw(X, w))
e = [teeth(k) for k in range(5)]; X = e[4][0]; tu = np.array([-2.6, -2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2, 2.6]); part['teeth'] = dict(P=np.stack([x[0] for x in e]), uv=np.concatenate([np.stack([tu * a, np.full(11, b)], 1) for a, b in ((1, 1.), (1, 1.4), (1, 2.), (1, 2.), (1.25, 2.), (1.25, 1.))]), T=e[0][1], blink=0 * X, talk=jaw(X, e[4][2] * .93))
np.savez_compressed(ROOT + 'light.npz', P=P, T=T, U=U, A=A, ear=is_ear, neck=i_neck, line=i_line, low=i_low, rimL=i_rim[1], rimR=i_rim[-1], blink=BL, talk=TK, jaw=JW, tones=np.array(tones), balls=np.stack([[f.balls[1], f.balls[-1]] for f in F]), pitch=np.degrees(float(ref.P['rf'][0])), nh=nh, map_u=np.stack([gu, Gu]), map_v=np.stack([gv, Gv]), wide=WIDE, **{f'{k}_{a}': v for k, d in part.items() for a, v in d.items()})
print({k: (v['P'].shape[1], len(v['T'])) for k, v in part.items()})
