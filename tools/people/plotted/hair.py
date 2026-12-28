"""One hairstyle for one face. Argument: box_braids | cornrows | ponytail | afro | low_cut. Two layers always: the scalp is painted first (parting, combed hair, hairline), then the hair grows out of it.
Writes hair_STYLE.npz (shape), skin_STYLE.png and bump_STYLE.png into the folder of the face."""
import sys, scipy.ndimage as nd; from common import *; from strands import *; import body; from PIL import Image; from scipy.interpolate import RegularGridInterpolator as RG, PchipInterpolator as PC; from scipy.spatial import cKDTree
STYLE = sys.argv[1]; LIGHT = bool(os.environ.get('LIGHT')); GUIDE = []  # LIGHT: only the lines the braids follow and how the scalp is parted, on the four faces' common middle, for the game (see ../styles.py)
S = np.load(DIR + 'surf.npz'); gu, gv = S['gu'], S['gv']; rad = RG((gu, gv), S['r'], bounds_error=False, fill_value=None); far = body.head_field(S); rng = np.random.default_rng(7); END = np.pi * K
LINE = lambda u: np.interp(np.abs(u), [0, 25, 48, 66, 82, 92, 100, 112, 126, 146, 170, 250], [76, 74, 66, 52, 32, 16, 6, 0, -20, -40, -52, -56])
def P(u, v, h=0.): u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); R = rad(np.stack([np.clip(u, gu[0], gu[-1]), np.clip(v, gv[0], 98.8)], -1)); X = np.stack([R * np.sin(u / K), v, AXV(v) + R * np.cos(u / K)], -1); return X + far(X)[1] * np.asarray(h)[..., None] if np.any(h) else X
MID = np.array([0, 18., -80.])
def onto(d):  # from the middle of the head out to the skin
    d = d / np.linalg.norm(d, axis=1, keepdims=True); t = np.linspace(20, 130, 441); X = MID + d[:, None] * t[None, :, None]; g = far(X)[0]; k = np.maximum(np.argmax(g > 0, 1), 1); a = np.take_along_axis(g, k[:, None] - 1, 1)[:, 0]; b = np.take_along_axis(g, k[:, None], 1)[:, 0]; return MID + d * (t[k - 1] + np.clip(-a / np.where(b > a, b - a, 1), 0, 1) * (t[1] - t[0]))[:, None]
def row(W, n=14):  # a smooth row over the scalp through these places
    d = spline(np.asarray(W) - MID, n, False); d /= np.linalg.norm(d, axis=1, keepdims=True); d = np.stack([np.convolve(np.pad(d[:, k], 4, mode='reflect', reflect_type='odd'), np.ones(9) / 9, 'valid') for k in range(3)], 1); return onto(d)
def crown(deg, x=0.): t = np.radians(deg); return MID + np.array([x / 90, np.sin(t), np.cos(t)]) * 90


def fall(X, R, steps=260, side=None, stiff=0, face=True):
    """Let hanging braids come to rest: gravity, their own length, and nothing passing through head, ears, shoulders, arms or each other. X: braids x points x 3 (first two points fixed); R: half width."""
    B, M = X.shape[:2]; X = X.copy(); O = X.copy(); hold = X[:, :2 + stiff].copy(); L = np.linalg.norm(np.diff(X, axis=1), axis=2); L = np.maximum(L, 1.); r = np.broadcast_to(R, (B, M)); idx = np.repeat(np.arange(B), M)
    for it in range(steps):
        V = (X - O) * .86; O = X.copy(); X = X + V + np.array([0, -.55, 0]) + (0 if side is None else side(X) * .25)
        for _ in range(7):
            for s in (0, 1):  # neighbours keep their distance
                a, b = X[:, s:-1:2], X[:, s + 1::2]; d = b - a; l = np.linalg.norm(d, axis=2, keepdims=True) + 1e-6; c = d * (1 - L[:, s::2, None][:, :d.shape[1]] / l) * .5; X[:, s:-1:2] = a + c; X[:, s + 1::2] = b - c
            d = X[:, 2:] - X[:, :-2]; l = np.linalg.norm(d, axis=2, keepdims=True) + 1e-6; c = d * np.clip(1 - 1.86 * L[:, 1:, None] / l, -1, 0) * .25; X[:, :-2] += c; X[:, 2:] -= c; X[:, :2 + stiff] = hold
        for _ in range(2):
            d, n, u = far(X); X += n * np.clip(r * 1.02 + .4 - d, 0, 6)[..., None]
            for F, k in ((body.torso, 1.5), (body.arms, 2.), (body.ears, .6)):
                d = F(X); m = d < r * 1.05 + k + 4
                if m.any(): dd, n = body.implicit(F, X[m]); X[m] += n * np.clip(r[m] * 1.05 + k - dd, 0, 5)[:, None]
            if face and LIGHT: lim = np.interp(X[..., 1], [-112, -80, -40, 0, 30, 50, 66], [50, 57, 67, 73, 70, 58, 0]); m = (np.abs(X[..., 0]) < lim) & (X[..., 2] > -58) & (X[..., 1] > -112); X[..., 0] += np.where(m, np.sign(X[:, :1, 0]) * np.clip(lim - np.abs(X[..., 0]), 0, 2.5), 0)
            elif face: u = np.arctan2(X[..., 0], X[..., 2] - AXV(X[..., 1])); lim = np.interp(X[..., 1], [-110, -80, -40, 0, 30, 50, 70], [54, 66, 78, 82, 78, 62, 30]) / K; m = (np.abs(u) < lim) & (X[..., 2] > -60) & (X[..., 1] > -112); X[..., 0] += np.where(m, np.sign(X[:, :1, 0]) * np.clip((lim - np.abs(u)) * K, 0, 2.5), 0)
            if it % 2 == 0 or it > steps - 30:
                Q = X.reshape(-1, 3); q = cKDTree(Q).query_pairs(2 * r.max() * .98, output_type='ndarray'); q = q[idx[q[:, 0]] != idx[q[:, 1]]]
                if len(q): d = Q[q[:, 0]] - Q[q[:, 1]]; l = np.linalg.norm(d, axis=1) + 1e-6; w = np.clip((r.reshape(-1)[q[:, 0]] + r.reshape(-1)[q[:, 1]]) * .94 - l, 0, 3)[:, None] * d / l[:, None] * .42; T = np.zeros_like(Q); C = np.zeros(len(Q)); np.add.at(T, q[:, 0], w); np.add.at(T, q[:, 1], -w); np.add.at(C, q.ravel(), 1); X = (Q + T / np.maximum(C, 1)[:, None] * 1.6).reshape(X.shape)
            X[:, :2 + stiff] = hold
    return X


def smooth(X, n=2):
    for _ in range(n): X[:, 2:-1] = X[:, 2:-1] * .5 + (X[:, 1:-2] + X[:, 3:]) * .25
    return X


def braid(c, up, R, flat=0, **k):  # flat: how many of its first points lie on the scalp
    if LIGHT: GUIDE.append((np.asarray(c, float), np.broadcast_to(up, np.shape(c)).astype(float), np.broadcast_to(R, len(c)).astype(float), flat)); return None
    return plait(c, up, R, **k)


def fuzz(C, R, n):  # short hairs that work loose along a braid
    k = rng.integers(3, max(4, len(C) - 6), n); d = rng.normal(0, 1, (n, 3)); t = np.gradient(C, axis=0)[k]; t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; d -= t * (d * t).sum(1, keepdims=True); d /= np.linalg.norm(d, axis=1, keepdims=True); r = np.broadcast_to(R, len(C))[k][:, None]; l = rng.uniform(5, 14, n)[:, None, None]; s = np.linspace(0, 1, 6)[None, :, None]; return (C[k] + d * r * .8)[:, None] + t[:, None] * l * s + d[:, None] * l * .38 * np.sin(s * 2.2) + rng.normal(0, .5, (n, 1, 3)) * s


# ---- the scalp picture ------------------------------------------------------------------------------------------------
if LIGHT: W, H = 1536, 849
else: I = Image.open(DIR + 'bald.png'); W, H = I.size; C = (np.asarray(I, float) / 255)**2.2
UU, VV = np.meshgrid((np.arange(W) + .5) / W * 2 * END - END, 99 - (np.arange(H) + .5) / H * 271)
if not LIGHT: hl = np.load(ROOT + 'hairline.npy'); hl = np.stack([nd.zoom(hl[..., i], (H / hl.shape[0], W / hl.shape[1]), order=1)[:H, :W] for i in (0, 1)], -1); skin = np.median(C[(np.abs(UU) < 30) & (VV > 40) & (VV < 55)], 0)
zone = slice(0, int((99 + 75) / 271 * H)); U2, V2 = UU[zone][::2, ::2], VV[zone][::2, ::2]; X2 = P(U2, V2); up2 = lambda a: a if LIGHT else nd.zoom(a, (UU[zone].shape[0] / a.shape[0], W / a.shape[1]), order=1)[:UU[zone].shape[0], :W]
out_ = {}
def noise(s, seed): g = np.random.default_rng(seed).normal(0, 1, 4096); g = nd.gaussian_filter1d(g, .8, mode='wrap'); return np.interp(np.mod(s, 4096), np.arange(4096), g / g.std())
def scalp(along, out, part, dark=1., low=0.):
    """along/out: where a place is along the nearest braid and how far from it, in mm (combed hair runs between); part: 1 on a parting."""
    if LIGHT: out_['scalp'] = (np.clip(np.stack([.5 + .3 * (noise(along * 1.1 + out * .6, 1) * .5 + noise(along * .5 + out * .32, 2) * .4), np.broadcast_to(part, U2.shape) * sm(3, 12, V2 - LINE(U2))], -1), 0, 1) * 255).round().astype('u1'); return  # combed relief and partings, on a grid from -245 to 245 mm round the head and 99 down to -75 mm
    comb = noise(up2(along) * 1.9 + up2(out) * .9, 1) * .30 + noise(up2(along) * .7 + up2(out) * .45, 2) * .20; u, v = UU[zone], VV[zone]; n = nd.gaussian_filter(rng.normal(0, 1, u.shape), (.9, 3)); n /= n.std(); a = sm(-6, 9, v - LINE(u) + 2.0 * np.clip(n, -2, 2)); k = hl[zone][..., 1] * sm(100, 88, np.abs(u)); a = a * (1 - k) + hl[zone][..., 0] * k; a = np.clip(a * (1 - low), 0, 1); p = up2(part) * sm(3, 12, v - LINE(u)); p = np.clip(p * (1 + .5 * n * (p < .95)), 0, 1) * .86
    hair = np.array([.0145, .0105, .0085]) * np.exp(comb)[..., None] * dark; o = C.copy(); base = o[zone]; roots = skin * .74 * (1 - .25 * np.clip(n, -1, 1.5) * .5)[..., None]; h = hair * (1 - p[..., None]) + roots * p[..., None]; o[zone] = base * (1 - a[..., None]) + h * a[..., None]
    b = np.asarray(Image.open(DIR + 'bump.png').resize((W, H)), float) / 255; b[zone] = b[zone] * (1 - a) + (.5 + .16 * comb - .12 * p) * a; Image.fromarray((np.clip(o, 0, 1)**(1 / 2.2) * 255).astype('uint8')).save(DIR + f'skin_{STYLE}.png'); Image.fromarray((np.clip(b, 0, 1) * 255).astype('uint8')).save(DIR + f'bump_{STYLE}.png')
def by_rows(rows):  # parting half-way between rows; hair combed slantwise into them
    Q = np.concatenate(rows); i = np.concatenate([np.full(len(r), k) for k, r in enumerate(rows)]); s = np.concatenate([np.r_[0, np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))] + k * 311 for k, r in enumerate(rows)]); d, j = cKDTree(Q).query(X2.reshape(-1, 3), k=60); own = i[j[:, 0]]; other = np.where(i[j] != own[:, None], d, 1e3).min(1); d0 = d[:, 0]; f = lambda a: a.reshape(U2.shape); return f(s[j[:, 0]]), f(d0), f(np.exp(-((other - d0) / 1.6)**2))


out = {}; add = lambda name, parts: None if LIGHT else out.update({f'{name}_{k}': v for k, v in zip('VFT', join(parts))})
BASE = {'box_bob': 'box_braids', 'twists_long': 'box_braids', 'twists_mini': 'box_braids', 'all_back': 'cornrows', 'all_back_long': 'cornrows', 'bald_braids': 'cornrows', 'shuku': 'ponytail'}; KIND, STYLE_ = STYLE, STYLE; STYLE = BASE.get(STYLE, STYLE)
taper = lambda n, a, b, tip=.18: np.interp(np.linspace(0, 1, n), [0, .5, .86, 1], [a, (a + b) / 2, b, b * tip])

if STYLE == 'box_braids':
    # boxes: rings of about 28 mm from the crown down, each ring cut into boxes; one braid from the middle of each
    vs = np.linspace(98.6, -56, 600); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P(np.full(600, 165.), vs), axis=0), axis=1))] + 14; A = lambda v: np.interp(-np.asarray(v), -vs, arc); step = {'twists_long': 31., 'twists_mini': 27.}.get(KIND, 28.); roots = []; edge = np.full(U2.shape, 1e3); near = np.full(U2.shape, 1e3); ang = np.zeros(U2.shape); a2 = A(V2); ring = np.floor(a2 / step).astype(int); edge = np.minimum(edge, np.minimum(a2 - ring * step, (ring + 1) * step - a2))
    for i in range(int(A(-56) // step) + 1):
        v = np.interp((i + .5) * step, arc, vs) if (i + .5) * step > 14 else 98.; g = float(np.mean(rad(np.stack([np.linspace(60, 240, 9), np.full(9, v)], 1)))) / K; free = [u for u in np.linspace(0, END, 400) if v > LINE(u) + 1]
        if not free: continue
        u0 = 0. if v > 80 else free[0]; half_ = 0. if v > 80 or i % 2 else .5; n = max(1, int(round((END - u0) * g / step + half_))); w = (END - u0) / (n - half_); m = ring == i; k = np.clip((END - np.abs(U2)) / w + half_, 0, n - 1e-6); e = np.minimum(k % 1, 1 - k % 1) * w * g; edge[m] = np.minimum(edge[m], np.where(np.abs(U2)[m] > u0 - 2, e[m], 1e3)); c = END - (np.floor(k) + .5 - half_) * w; dx = (np.abs(U2) - c) * g; dy = a2 - (i + .5) * step; near[m] = np.hypot(dx, dy)[m]; ang[m] = (np.arctan2(dy, dx) * 14 + i * 97 + np.floor(k) * 31)[m]
        for j in range(n):
            u = END - (j + .5 - half_) * w
            if v > LINE(u) + 7: roots.append((u, v))
    scalp(ang, near * .25, np.exp(-(edge / .75)**2)); roots = np.array(roots); two = roots[:, 0] < END - 2; u = np.r_[roots[:, 0], -roots[two, 0]]; v = np.r_[roots[:, 1], roots[two, 1]]; p0 = P(u, v, .5); n0 = far(p0)[1]; N = len(u); short = KIND in ('box_bob', 'twists_mini'); M = 38 if short else 64; hs = 7.6; print(STYLE, N, 'braids')
    front = (p0[:, 0] < 0) & (p0[:, 2] > (-52 if LIGHT else -78)) & (np.abs(u) < 140) & (not short); bk = sm(-52, -100, p0[:, 2]); dn = np.stack([np.sign(p0[:, 0]) * (.8 - .72 * bk), -.6 - 0 * v, -.12 - .75 * bk], 1); dn -= n0 * (dn * n0).sum(1, keepdims=True); dn /= np.linalg.norm(dn, axis=1, keepdims=True) + 1e-9; R0 = {'twists_long': 6.6, 'twists_mini': 5.6}.get(KIND, 5.6); X = np.zeros((N, M, 3)); X[:, 0] = p0 - n0 * 1.5; X[:, 1] = p0 + dn * hs * .85 + n0 * 4.2
    lay = 5 + (v + 56) * .11; o = p0 * [1, 0, 1] - [0, 0, -85]; o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-6; rim = o * (np.array([75, 0, 92.]) + lay[:, None]) + [0, 0, -85]
    for k in range(2, M): s = (k - 1) * hs; t = np.clip(s / 110, 0, 1)[None] if np.ndim(s) else min(s / 110, 1); top = X[:, 1] + (rim - X[:, 1]) * [1, 0, 1] * np.sin(t * np.pi / 2); X[:, k] = np.stack([top[:, 0], X[:, 1, 1] - max(0, s - 38 * np.sin(t * np.pi / 2)) + 4, top[:, 2]], 1); w = sm(-25, -125, X[:, k, 1]); X[:, k, 2] = X[:, k, 2] * (1 - w) + w * np.where(front, np.maximum(X[:, k, 2], 6 + .25 * lay), np.minimum(X[:, k, 2], -165 - .6 * lay)); X[:, k, 0] *= 1 - .22 * w
    def side(Q): y = Q[..., 1]; f = sm(-50, -120, y); return np.stack([np.where(front[:, None], (np.clip(Q[..., 0], -104, -52) - Q[..., 0]) * .03, (np.clip(Q[..., 0], -92, 92) - Q[..., 0]) * .035) * f, 0 * y, np.where(front, .22, -.30)[:, None] * f], -1)
    r = np.stack([taper(M, R0, 3.6)] * N); X = smooth(fall(X, r, 340, side)); low = rng.uniform(-128, -108, N) if KIND == 'box_bob' else rng.uniform(-112, -84, N) if short else rng.uniform(-415, -300, N); keep = [max(18, int(np.argmax(X[i, :, 1] < low[i])) or M) for i in range(N)]; T_ = []
    for i in range(N): c = X[i, :keep[i]]; T_.append(braid(c, np.gradient(c, axis=0) * 0 + np.r_[[n0[i]], np.tile(o[i], (len(c) - 1, 1))], np.r_[R0 * .55, (taper(len(c), R0, R0 * .82, .5) if short else taper(len(c), R0, 3.4, .12))[1:]], at=tuple(rng.uniform(0, 1, 2))))
    add('braids', T_); add('fuzz', [wisps(np.concatenate([fuzz(X[i, :keep[i]], 5, 16) for i in range(N)]), .055)])

elif STYLE in ('cornrows', 'ponytail'):
    if STYLE == 'cornrows':  # five rows a side, from the hairline straight back to the nape
        half = [[(9, 83), crown(62, 10), crown(100, 11), crown(140, 11), (233, 10), (236, -46)], [(31, 81), crown(64, 33), crown(98, 38), crown(136, 36), (214, 8), (221, -46)], [(53, 72), crown(58, 53), crown(92, 63), (165, 62), (193, 6), (206, -45)], [(73, 54), (96, 60), (124, 54), (152, 34), (174, -6), (190, -43)], [(88, 33), (106, 35), (128, 28), (146, 8), (160, -18), (174, -42)]]; R0, tail, start = {'all_back': (5.0, 62, 2.4), 'all_back_long': (5.2, 430, 2.4), 'bald_braids': (10.5, 440, 4.4)}.get(KIND, (7.4, 185, 3.2))
    else:  # rows from all round the head up to one point at the crown
        top = MID + np.array([0, .80, -.60]) * 90; near_ = lambda a: MID + np.array([np.sin(np.radians(a)) * .22, .80 - .13 * np.cos(np.radians(a)), -.60 + .20 * np.cos(np.radians(a))]) * 90
        half = [[(8, 83), crown(66, 13), crown(92, 9), near_(12)], [(29, 81), crown(66, 34), crown(92, 27), near_(38)], [(50, 73), crown(60, 55), crown(88, 47), near_(62)], [(69, 57), (92, 70), (124, 80), near_(86)], [(85, 38), (108, 54), (140, 68), near_(108)], [(96, 21), (124, 40), (158, 60), near_(128)], [(131, -10), (152, 22), (178, 56), near_(146)], [(163, -36), (180, 8), (204, 52), near_(162)], [(204, -46), (212, 0), (228, 50), near_(174)]]; R0, start = 5.2, 2.6
    rows = [row(np.array([P([q[0]], [q[1]])[0] if len(q) == 2 else q for q in h])) for h in half]; 
    if KIND in ('all_back', 'all_back_long', 'bald_braids'):
        L5 = [np.stack([np.interp(np.linspace(0, 1, 70), np.linspace(0, 1, len(q)), q[:, c]) for c in range(3)], 1) for q in rows]; n_ = {'all_back': 7, 'all_back_long': 6, 'bald_braids': 3}[KIND]; at_ = np.linspace(-.12 if n_ > 3 else .22, 4.05 if n_ > 3 else 3.7, n_); rows = [onto((lambda k, f: L5[k] * (1 - f) + L5[k + 1] * f)(min(3, max(0, int(np.floor(t)))), t - min(3, max(0, int(np.floor(t))))) - MID) for t in at_]
    rows = rows + [r * [-1, 1, 1] for r in rows]; scalp(*by_rows(rows)); T_ = []; ends = []; fz = []
    for i, p in enumerate(rows):
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; n = far(p)[1]; grow = R0 * np.interp(L, [0, 22, 60, L[-1]], [.42, .72, 1, 1]); q = p + n * (grow * .62 - 2.2 * sm(10, 0, L))[:, None]
        if STYLE == 'cornrows': ends.append((q, n, grow))
        else: T_.append(braid(q, n, grow, flat=len(q), at=tuple(rng.uniform(0, 1, 2)))); fz.append(fuzz(q, grow, 14))
    if STYLE == 'cornrows':
        N = len(ends); M = 26 if tail < 200 else 56; hs = tail / (M - 3); X = np.zeros((N, M, 3))
        for i, (q, n, g) in enumerate(ends): d = q[-1] - q[-3]; d /= np.linalg.norm(d); X[i, 0] = q[-2]; X[i, 1] = q[-1]; X[i, 2:] = q[-1] + np.array([0, -1., 0]) * hs * np.arange(1, M - 1)[:, None] + d * 4 + np.array([0, 0, -4.])
        r = np.stack([taper(M, R0 * .92, 3.2, .3)] * N); X = smooth(fall(X, r, 220, lambda Q: np.array([0, 0, -.35 if not LIGHT else -.8]) * sm(-40 if LIGHT else -60, -110, Q[..., 1])[..., None]))
        for i, (q, n, g) in enumerate(ends):
            m = max(16, int(M * rng.uniform(.84, 1))); c = np.r_[q[:-2], X[i, :m]]; T_.append(braid(c, np.r_[n[:-2], np.tile(n[-1] * [1, .2, 1], (m, 1))], np.r_[g[:-2], taper(m, g[-1], 3.4, .75)], flat=len(q) - 2, at=tuple(rng.uniform(0, 1, 2)))); fz.append(fuzz(c, 6, 26)); e = X[i, m - 1]; k = 26; s = np.linspace(0, 1, 6)[None, :, None]; fz.append(e + rng.normal(0, 1.1, (k, 1, 3)) + np.array([0, -1, 0]) * rng.uniform(12, 30, (k, 1, 1)) * s + rng.normal(0, 1.4, (k, 1, 3)) * s)
    else:
        nrm = np.array([0, .80, -.60]); a = np.linspace(0, 2 * np.pi, 80); e1 = np.array([1., 0, 0]); e2 = np.cross(nrm, e1); c0 = onto(nrm[None])[0]
        for h, rr, R1 in (() if KIND == 'shuku' else ((4, 21, 7.6), (15, 20.5, 8.), (27, 18, 7.6), (37, 14, 6.5))): T_.append(braid(c0 + nrm * h + (np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2) * rr, np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2, R1))  # a braid wound three times round the base
        N, M = (22, 50) if KIND == 'shuku' else (34, 58); hs = 7.6; g = np.arange(N) * 2.39996; q = np.sqrt((np.arange(N) + .5) / N) * 13.5; X = np.zeros((N, M, 3)); fan = np.cos(g)[:, None] * e1 + np.sin(g)[:, None] * e2; b = c0 + nrm * (2 if KIND == 'shuku' else 26) + fan * q[:, None]; X[:, 0] = b
        for k in range(1, M): s = k * hs; t = min(s / 95, 1); X[:, k] = b + nrm * 34 * np.sin(t * np.pi / 2) + fan * q[:, None] * 1.5 * t + np.array([0, 0, -1.]) * (26 * t + 10 * t * (fan @ np.array([0, .6, -.8]))[:, None]) + np.array([0, -1, 0]) * max(0, s - 52)
        r = np.stack([taper(M, 5.3, 4.)] * N); X = smooth(fall(X, r, 260, lambda Q: np.array([0, 0, .10]) * sm(20, -80, Q[..., 1])[..., None], stiff=2, face=False))
        for i in range(N): m = int(M * rng.uniform(.9, 1)); T_.append(braid(X[i, :m], fan[i] + [0, 0, -.3], taper(m, 5.3, 3.8, .2), at=tuple(rng.uniform(0, 1, 2)))); fz.append(fuzz(X[i, :m], 5, 14))
    add('braids', T_); add('fuzz', [wisps(np.concatenate(fz), .055)]) if STYLE == 'cornrows' and len({f.shape[1] for f in fz}) == 1 else add('fuzz', [wisps(f, .055) for f in fz])

else:  # hair worn out: every curl grows from its own place on the scalp
    n = {'afro': 14000, 'low_cut': 27000}[STYLE]; n_ = n * 14; u = rng.uniform(-END, END, n_); v = np.where(rng.uniform(0, 1, n_) < .45, 98.8 - 40 * rng.uniform(0, 1, n_)**2, rng.uniform(-58, 98.8, n_)); dens = np.where(v > 58.8, .45 / (2 * np.sqrt(np.clip((98.8 - v) * 40, .4, None))), 0) + .55 / 156.8; X = P(u, v); w = np.linalg.norm(np.cross(P(u + .5, v) - P(u - .5, v), P(u, np.minimum(v + .1, 98.8)) - P(u, v - .1)), axis=1) / dens; w /= np.percentile(w, 99); in_ = v - LINE(u) + rng.normal(0, 2.2, len(u)); ok = (rng.uniform(0, 1, len(u)) < np.clip(w, 0, 1) * sm(-4, 10, in_) * ((body.ears(X) > 1) | (STYLE == 'afro'))); u, v, X, in_ = (a[ok][:n] for a in (u, v, X, in_)); k = int(n * .014); a, b = rng.uniform(0, 6.283, k), 19 * np.sqrt(rng.uniform(0, 1, k)); X[:k] = np.stack([b * np.sin(a), np.full(k, 98.6), AXV(98.6) + b * np.cos(a)], 1); v[:k] = 98.6; u[:k] = (a - np.pi) * K; in_[:k] = 60; N0 = far(X)[1]; n = len(u); near = cKDTree(X)
    if STYLE == 'low_cut':
        scalp(U2 * 1.0 + 6 * np.sin(V2 * .5), V2 * .8, np.zeros(U2.shape), low=0.); h = 9.5 * sm(-2, 40, in_) * (1 - .35 * sm(45, -10, v)) + 1.1; m = 12; seeds = X[rng.choice(n, 2600, replace=False)]; own = cKDTree(seeds).query(X)[1]; pull = seeds[own] - X; t = np.linspace(0, 1, m); e1 = np.cross(N0, [0, 1., .2]); e1 /= np.linalg.norm(e1, axis=1, keepdims=True); e2 = np.cross(N0, e1); wave = np.sin(X[:, 1] * .55 + 1.6 * np.sin(X[:, 0] * .11) + X[:, 2] * .10); ph = rng.uniform(0, 6.28, len(seeds))[own] + rng.normal(0, .35, n); lean = (np.cos(ph)[:, None] * e2 + np.sin(ph)[:, None] * e1) * -1.; turn = rng.uniform(1.6, 2.4, n) * 2 * np.pi * np.clip(h / 7, .3, 1); rr = 1.15 * np.clip(h / 7, .2, 1)
        Q = X[:, None] - N0[:, None] * .3 + N0[:, None] * (h[:, None] * .80 * np.sin(t * 1.9))[..., None] + lean[:, None] * (h[:, None] * .28 * t**1.3)[..., None] + pull[:, None] * (.75 * t**1.2)[None, :, None] + (e1[:, None] * np.cos(turn[:, None] * t + ph[:, None])[..., None] + e2[:, None] * np.sin(turn[:, None] * t + ph[:, None])[..., None]) * (rr[:, None] * t)[..., None]; add('curls', [tubes(Q, .27 * (1 - .6 * t[None]**2) * np.clip(h / 5, .45, 1)[:, None], 3)])
    else:
        scalp(U2, V2, np.exp(-((X2[..., 0] - 14) / 1.1)**2) * (V2 > 60) * (X2[..., 2] > -75)); G = 2500; root = X[:G]; rv, ru, rn = v[:G], u[:G], N0[:G]; own = cKDTree(root).query(X)[1]; part = root[:, 0] - 14; away = np.where(np.abs(part) < 60, np.sign(part), np.sign(root[:, 0])); c = np.array([0, 24, -90.]); big = np.array([128, 124, 124.])
        d = rn * [1, .8, 1] + np.stack([away * .55 * sm(20, 90, rv) * sm(-105, -55, root[:, 2]), 0 * rv, np.where(np.abs(ru) < 90, .18, 0)], 1) - np.array([0, 1., 0]) * (.62 * sm(56, 5, rv))[:, None] + rng.normal(0, .12, (G, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); m = 46; s = np.linspace(0, 1, m); dd, bb = d / big, (root - c) / big; A_, B_, C_ = (dd**2).sum(1), (bb * dd).sum(1), (bb**2).sum(1) - 1
        lump = 1 + .07 * np.sin(root[:, 0] * .06 + 1) * np.sin(root[:, 1] * .07) + .05 * np.sin(root[:, 2] * .09); reach = np.clip((-B_ + np.sqrt(np.maximum(B_**2 - A_ * C_, 0))) / A_, 16, 92) * (.42 + .58 * rng.uniform(0, 1, G)**.45) * rng.uniform(.88, 1.12, G) * lump; sag = 30 * (reach / 60)**1.8; mid = root[:, None] + d[:, None] * (reach[:, None] * s)[..., None] + np.array([0, -1., 0]) * (sag[:, None] * s**2)[..., None]; t_ = np.gradient(mid, axis=1); t_ /= np.linalg.norm(t_, axis=2, keepdims=True); e1 = np.cross(t_, [.2, .1, 1.]); e1 /= np.linalg.norm(e1, axis=2, keepdims=True); e2 = np.cross(t_, e1)
        coil = rng.uniform(2.6, 4.3, G); turns = (reach + 10) / rng.uniform(8.5, 13., G); a = rng.uniform(0, 6.28, G)[own][:, None] + rng.normal(0, .30, n)[:, None] + 2 * np.pi * turns[own][:, None] * s; k = coil[own][:, None] * rng.uniform(.82, 1.15, n)[:, None] * sm(.02, .28, s) * (1 + .3 * s); o = rng.normal(0, .55, (n, 3)); Q = mid[own] + (X - root[own])[:, None] * (1 - sm(0, .40, s))[None, :, None] + e1[own] * (np.cos(a) * k)[..., None] + e2[own] * (np.sin(a) * k)[..., None] + o[:, None] * (.5 + 1.1 * s**2)[None, :, None]
        if LIGHT: e_ = mid[:, ::5]; fx = e_.reshape(-1, 3); uu = np.arctan2(fx[:, 0], fx[:, 2] + 76) * K; lim = np.interp(fx[:, 1], [-110, -60, 0, 30, 55, 75], [80, 82, 84, 74, 58, 0]); ok = ~((np.abs(uu) < lim) & (fx[:, 2] > -60)).reshape(G, -1).any(1); np.savez_compressed(os.path.dirname(os.path.abspath(__file__)) + '/guides/afro.npz', lines=e_[ok].astype('f4'), reach=reach[ok], scalp=out_['scalp']); print('afro', ok.sum(), 'lines'); sys.exit()
        f = Q.reshape(-1, 3); uu = np.arctan2(f[:, 0], f[:, 2] + 76) * K; lim = np.interp(f[:, 1], [-110, -60, 0, 30, 55, 75], [80, 82, 84, 74, 58, 0]); m_ = (np.abs(uu) < lim) & (f[:, 2] > -60); bad = m_.reshape(n, m).any(1); body_ = (body.torso(f).reshape(n, m) < 2).any(1); inside = (far(Q[:, 12:])[0] < 1).any(1); keep = ~(bad | body_ | inside); Q = Q[keep]; print(STYLE, len(Q), 'curls'); w = rng.uniform(.75, 1.25, len(Q))[:, None] * (1 - .72 * s[None]**2); shell = np.meshgrid(np.linspace(-END, END, 200), np.linspace(-50, 98.8, 70), indexing='ij'); a, b_ = (q.ravel() for q in shell); p = P(a, b_); nn = far(p)[1]; dd = nn * [1, .8, 1] / big; bb = (p - c) / big; A1, B1, C1 = (dd**2).sum(1), (bb * dd).sum(1), (bb**2).sum(1) - 1; q = p + nn * (2 + .27 * np.clip((-B1 + np.sqrt(np.maximum(B1**2 - A1 * C1, 0))) / A1, 0, 80) * sm(2, 40, b_ - LINE(a)) * sm(-60, 10, b_))[:, None]; F = grid(200, 69); F = F[(b_ - LINE(a))[F].min(1) > 3]; add('shell', [(q, F, np.stack([a / 40, b_ / 60], 1))]); add('curls', [tubes(Q, w * .92, 3)])
        k = rng.integers(0, len(Q), 9000); j = rng.integers(16, m - 3, 9000); o = Q[k, j]; q = Q[k, j] - c; q /= np.linalg.norm(q, axis=1, keepdims=True); s2 = np.linspace(0, 1, 12); a = rng.uniform(0, 6.28, 9000)[:, None] + rng.uniform(9, 20, 9000)[:, None] * s2; e = rng.normal(0, 1, (9000, 3)); e -= q * (e * q).sum(1, keepdims=True); e /= np.linalg.norm(e, axis=1, keepdims=True); g = np.cross(q, e); l = rng.uniform(5, 15, 9000)[:, None]; Z = o[:, None] + q[:, None] * (l * s2)[..., None] + (e[:, None] * np.cos(a)[..., None] + g[:, None] * np.sin(a)[..., None]) * (1.7 * s2)[None, :, None]; zu = np.arctan2(Z[..., 0], Z[..., 2] + 76) * K; ok = ~((np.abs(zu) < np.interp(Z[..., 1], [-110, 0, 40, 75], [80, 82, 66, 0])) & (Z[..., 2] > -60)).any(1); add('fuzz', [wisps(Z[ok], .085)])
if LIGHT:
    n_ = [len(g[0]) for g in GUIDE]; np.savez_compressed(os.path.dirname(os.path.abspath(__file__)) + f'/guides/{KIND}.npz', n=n_, flat=[g[3] for g in GUIDE], c=np.concatenate([g[0] for g in GUIDE]).astype('f4'), up=np.concatenate([g[1] for g in GUIDE]).astype('f4'), r=np.concatenate([g[2] for g in GUIDE]).astype('f4'), scalp=out_['scalp']); print(KIND, len(GUIDE), 'braids'); sys.exit()
if STYLE == 'afro': Image.fromarray((np.clip((np.asarray(Image.open(ROOT + 'strand.png'), float) / 255)**2.2 * [1.45, 1.40, 1.35], 0, 1)**(1 / 2.2) * 255).astype('uint8')).save(ROOT + 'curl.png')
np.savez(DIR + f'hair_{STYLE}.npz', **{k: v.astype('f4' if v.dtype.kind == 'f' else 'i4') for k, v in out.items()}); print(DIR.rstrip('/').split('/')[-1], STYLE, {k[:-2]: len(v) for k, v in out.items() if k.endswith('_F')}, 'triangles')
