"""Everything on the head that is not skin: eyes, lashes, ears, hair and a plain tee. All of it plotted or drawn by rule."""
import bpy, scipy.ndimage as nd; from common import *; import body; from strands import tube as tube3; from scipy.interpolate import PchipInterpolator as PC, RegularGridInterpolator as RG; from matplotlib.path import Path
tube = lambda C, r, sides=8: tube3(C, r, sides)[:2]
spl = lambda q, n=8, closed=False: spline(q, n, closed)


def ear():
    """The ear traced on the three-quarter picture: its outline, and how far each fold stands out, on neat rings from the rim to the bowl."""
    P = solved('reference'); mm = float(P['mm']); M = Ro.from_rotvec(P['rq']).as_matrix(); T = np.array([*P['tq'], 0])
    out = spl([(868, 574), (880, 562), (895, 552), (912, 546), (930, 545), (945, 551), (956, 563), (960, 580), (961, 600), (957, 622), (952, 645), (946, 665), (938, 685), (927, 705), (912, 722), (898, 738), (882, 751), (866, 757), (850, 753), (840, 745), (836, 735), (840, 715), (845, 695), (850, 675), (855, 655), (856, 635), (856, 615), (860, 592)], 12, True)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[out, out[:1]], axis=0), axis=1))]; n, m = 120, 26; t = np.arange(n) / n * L[-1]; out = np.stack([np.interp(t, L, np.r_[out[:, k], out[:1, k]]) for k in (0, 1)], 1); mid = np.array([893., 652.]); rho = np.linspace(1, 0, m + 1)[:-1]; U = np.r_[(mid + (out - mid) * rho[:, None, None]).reshape(-1, 2), mid[None]]; R = np.r_[np.repeat(rho, n), 0]
    near = lambda c: np.min(np.linalg.norm(U[:, None] - spl(c, 10)[None], axis=2), 1); bump = lambda c, s: np.exp(-(np.hypot((U[:, 0] - c[0]) / s[0], (U[:, 1] - c[1]) / s[1]))**2)
    z = 4.2 * np.exp(-(near([(874, 640), (868, 612), (872, 586), (886, 569), (906, 560), (928, 559), (942, 570), (947, 592), (945, 616), (940, 642), (933, 668), (922, 692)]) / 8.5)**2) + 3.4 * np.exp(-(near([(905, 586), (918, 602), (926, 625), (925, 650), (914, 672), (896, 688)]) / 10)**2) + 2.0 * np.exp(-(near([(886, 612), (904, 608), (918, 612)]) / 7)**2)
    z += -3.6 * bump((886, 650), (17, 30)) + 3.0 * bump((861, 648), (8, 14)) + 2.0 * bump((880, 700), (11, 8)) + 2.2 * bump((868, 732), (24, 18)) - 2.2 * R**10; fr = np.array([(545, 905), (562, 880), (574, 868), (592, 860), (615, 856), (655, 855), (675, 850), (695, 845), (715, 840), (735, 836), (757, 866)], float); z -= 4.0 * (1 - sm(0, 10, U[:, 0] - np.interp(U[:, 1], fr[:, 0], fr[:, 1]))) * sm(745, 690, U[:, 1])
    a = (U[:, 0] * mm - P['cq'][0]) / P['sq']; b = (-U[:, 1] * mm - P['cq'][1]) / P['sq']; o = (np.array([0, 0, D]) - T) @ M; d = np.stack([a, b, np.full(len(a), -D)], 1) @ M; back = np.array([.22, 0, -.975]); nn = np.cross([.05, 1, 0], back); nn /= np.linalg.norm(nn); nn *= np.sign(nn[0]); V = o + d * (((np.array([71.8, -14, -63.]) - o) @ nn) / (d @ nn))[:, None] + nn * z[:, None]
    F = [f for r in range(m - 1) for j in range(n) for q in [(r * n + j, r * n + (j + 1) % n, (r + 1) * n + (j + 1) % n, (r + 1) * n + j)] for f in ([q[0], q[1], q[2]], [q[0], q[2], q[3]])] + [[(m - 1) * n + j, (m - 1) * n + (j + 1) % n, m * n] for j in range(n)]
    k = len(V); rim = V[:n]; c = rim.mean(0); back1 = rim - nn * 2.4 + (c - rim) * .015; back2 = rim - nn * 3.2 + (c - rim) * .16; W = np.r_[V, back1, back2]; F += [f for o0, o1 in ((0, k), (k, k + n)) for j in range(n) for q in [(o0 + j, o1 + j, o1 + (j + 1) % n, o0 + (j + 1) % n)] for f in ([q[0], q[1], q[2]], [q[0], q[2], q[3]])]; uv = np.stack([U[:, 0] / 1288, 1 - U[:, 1] / 1449], 1); e = np.cross(W[F[0][1]] - W[F[0][0]], W[F[0][2]] - W[F[0][0]]) @ nn
    return W, F if e > 0 else [f[::-1] for f in F], np.r_[uv, uv[:n], uv[:n]]


def blades(C,w):
    n,m=C.shape[:2]; t=np.gradient(C,axis=1); s=np.linspace(0,1,m); side=np.cross(t,[0,.3,1.0]); side/=np.linalg.norm(side,axis=2,keepdims=True)+1e-9; W=w*(1-s**1.7*.95); V=np.stack([C-side*W[None,:,None],C+side*W[None,:,None]],2).reshape(-1,3); q=np.array([k for a in range(m-1) for k in([2*a,2*a+1,2*a+3],[2*a,2*a+3,2*a+2])]); return V,(q[None]+(np.arange(n)*2*m)[:,None,None]).reshape(-1,3)
def lashes(M):
    out=[]; rng=np.random.default_rng(3)
    for s,rim in((1,M['rims'][0]),(-1,M['rims'][1])):
        q=M['V'][rim]; x=q[:,0]*s; lo,hi=q[np.argmin(x)],q[np.argmax(x)]; ln=lo[1]+(hi[1]-lo[1])*(x-lo[0]*s)/((hi[0]-lo[0])*s)
        for low in(0,1):
            p=q[(q[:,1]<ln) if low else (q[:,1]>=ln)]; p=p[np.argsort(p[:,0]*s)]; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; n=26 if low else 70; f=np.clip(np.linspace(.25 if low else .08,.985,n)+rng.normal(0,.004,n),0,1); r=np.stack([np.interp(f*L[-1],L,p[:,k]) for k in range(3)],1); a=np.linspace(0,1,7)
            if low: l=2.6*(.5+.5*f)*rng.uniform(.75,1.1,n); d=np.stack([s*((f-.45)*.9+rng.normal(0,.08,n)),-.8+0*f,.6+0*f],1); up=-.1+0*f; w=.055
            else: l=8.6*(.48+.52*sm(.05,.75,f))*rng.uniform(.85,1.08,n); d=np.stack([s*((f-.42)*1.2+rng.normal(0,.06,n)),-.05+0*f,1+0*f],1); up=.75+0*f; w=.115
            d/=np.linalg.norm(d,axis=1,keepdims=True); C=r[:,None]+d[:,None]*(l[:,None]*(a-.2*a**3))[...,None]+np.array([0,1.,0])*(l*up)[:,None,None]*(a**2.1)[None,:,None]; out.append(blades(C,w))
    V=np.concatenate([o[0] for o in out]); k=np.cumsum([0]+[len(o[0]) for o in out]); return V,np.concatenate([o[1]+k[i] for i,o in enumerate(out)])

def eye_picture(rim, c, R, s, N=1024):
    """Iris, white and the shade the lids throw on them, for one eye. The picture spans 60 degrees each way from where she looks."""
    yy, xx = np.mgrid[0:N, 0:N]; e = np.stack([(xx + .5) / N - .5, .5 - (yy + .5) / N], -1); r = np.hypot(e[..., 0], e[..., 1]) * 2; a = np.arctan2(e[..., 1], e[..., 0]); rng = np.random.default_rng(4); noise = nd.gaussian_filter1d(rng.normal(0, 1, 720), 1.6, mode='wrap'); n2 = nd.gaussian_filter1d(rng.normal(0, 1, 720), 5, mode='wrap'); ray = np.interp((a + np.pi) / (2 * np.pi) * 720, np.arange(720), noise / noise.std() * .22 + n2 / n2.std() * .14)
    warm = np.exp(-((r - .30) / .10)**2); iris = (np.array([.015, .0052, .0032]) + np.array([.022, .0072, .0032]) * warm[..., None]) * np.exp(ray * sm(.18, .30, r))[..., None] * (1 - .80 * sm(.36, .49, r))[..., None] * (1 + .8 * sm(.05, -.20, e[..., 1]))[..., None]; k = sm(.160, .195, r)[..., None]; iris = .0012 * (1 - k) + iris * k
    side = e[..., 0] * s * 2; w = np.array([.56, .515, .49]) * (1 - .30 * sm(.5, 1.0, r))[..., None]; pink = (.55 * sm(-.55, -.95, side) + .25 * sm(.65, 1.0, side))[..., None]; w = w * (1 - pink) + np.array([.36, .17, .14]) * pink; k = sm(.468, .510, r)[..., None]; col = iris * (1 - k) + w * k
    d = (rim - c) / np.linalg.norm(rim - c, axis=1, keepdims=True); th = np.arccos(np.clip(d[:, 2], -1, 1)) / np.radians(60) * .5; ph = np.arctan2(d[:, 1], d[:, 0]); p = np.stack([th * np.cos(ph), th * np.sin(ph)], 1); mid = (p[np.argmin(p[:, 0]), 1] + p[np.argmax(p[:, 0]), 1]) / 2; f = lambda q: np.interp(e[..., 0], *(q[np.argsort(q[:, 0])].T)); up, lo = f(p[p[:, 1] >= mid]), f(p[p[:, 1] < mid])
    shade = (1 - .78 * np.exp(-np.clip(up - e[..., 1], 0, 9) / .055)) * (1 - .30 * np.exp(-np.clip(e[..., 1] - lo, 0, 9) / .035)); col = col * shade[..., None]; g = (sm(-.020, -.008, e[..., 0]) * sm(.050, .038, e[..., 0]) * sm(.060, .070, e[..., 1]) * sm(.108, .098, e[..., 1]))[..., None] * .85; col = col * (1 - g) + g * .75
    im = bpy.data.images.new('eye', N, N); im.pixels.foreach_set(np.flipud(np.dstack([np.clip(col, 0, 1)**(1 / 2.2), np.ones((N, N))])).astype(np.float32).ravel()); im.pack(); return im


def eyes(mesh, mat, M, B, clay, tone):
    out = []; R = float(B['R']); V = M['V']
    for s, c, rim in ((1, B['BL'], V[M['rims'][0]]), (-1, B['BR'], V[M['rims'][1]])):
        a = np.radians(np.linspace(0, 78, 16)); m = 64; t = np.arange(m) / m * 2 * np.pi; d = np.concatenate([[[0, 0, 1.]]] + [np.stack([np.sin(k) * np.cos(t), np.sin(k) * np.sin(t), np.full(m, np.cos(k))], 1) for k in a[1:]]); uv = np.concatenate([[[.5, .5]]] + [np.stack([.5 + .5 * k / np.radians(60) * np.cos(t), .5 + .5 * k / np.radians(60) * np.sin(t)], 1) for k in a[1:]]); X = d.copy(); X[:, 2] += .05 * np.exp(-((np.arccos(np.clip(d[:, 2], -1, 1)) / .44)**4))
        F = [[0, 1 + i, 1 + (i + 1) % m] for i in range(m)] + [w for j in range(len(a) - 2) for i in range(m) for o in [1 + j * m] for w in ([o + i, o + m + i, o + m + (i + 1) % m], [o + i, o + m + (i + 1) % m, o + (i + 1) % m])]; e = mat('eye', (.6, .58, .56) if clay else (.5, .5, .5), .5, coat=.5, spec=.0)
        if not clay: k = e.node_tree.nodes; tx = k.new('ShaderNodeTexImage'); tx.image = eye_picture(rim, c, R, s); tx.extension = 'EXTEND'; e.node_tree.links.new(tx.outputs[0], k['Principled BSDF'].inputs['Base Color'])
        out.append(mesh('eye', c + R * X, F, e, uv)); n = len(rim); x = rim[:, 0] * s; i, o = np.argmin(x), np.argmax(x); ln = rim[i, 1] + (rim[o, 1] - rim[i, 1]) * (x - x[i]) / (x[o] - x[i]); inn = rim + (c - rim) / np.linalg.norm(c - rim, axis=1, keepdims=True) * 1.8; F = [w for i_ in range(n) for w in ([i_, (i_ + 1) % n, n + (i_ + 1) % n], [i_, n + (i_ + 1) % n, n + i_])]; g = (.42, .42, .43); out.append(mesh('lid', np.r_[rim, inn], F, mat('lid', g if clay else tuple(tone * [.75, .55, .5]), .35)))
        # the dark line at the root of the upper lashes, a little longer than the eye
        q = rim[(rim[:, 1] >= ln)]; q = q[np.argsort(q[:, 0] * s)]; f = np.linspace(0, 1, len(q)); tip = q[-1] + np.array([s * np.linspace(.4, 2.6, 6), np.linspace(.15, 1.3, 6), -np.linspace(.3, 2.0, 6)]).T; q = np.r_[q, tip]; w = np.r_[.10 + .36 * sm(.0, .45, f), np.linspace(.42, .03, 6)]; v, F = tube(q + [0, .02, .10], w, 6); out.append(mesh('line', v, F, mat('line', (.006, .0035, .003) if not clay else g, .6)))
        p = rim[i] + np.array([s * 1.3, .1, -.9]); th, ph = np.meshgrid(np.linspace(0, np.pi, 12), np.linspace(0, 2 * np.pi, 17)); v = p + np.stack([np.cos(th) * 1.9 * s, np.sin(th) * np.cos(ph) * 1.25, np.sin(th) * np.sin(ph) * 1.2], -1).reshape(-1, 3); F = [w for a_ in range(16) for b_ in range(11) for q0 in [a_ * 12 + b_] for w in ([q0, q0 + 12, q0 + 13], [q0, q0 + 13, q0 + 1])]; out.append(mesh('corner', v, F, mat('corner', (.30, .115, .09) if not clay else g, .25)))
    return out


def wrap(B):
    """The black head wrap of the line-up picture: its edge is traced there, and it stands a little off the head where the hair is pinned under it."""
    gu, gv, r = B['gu'], B['gv'], B['r']; f = RG((gu, gv), r, bounds_error=False, fill_value=None); E = np.array([(0, 83), (10, 82.6), (19, 81), (36, 73), (50, 61), (60, 45), (65, 28), (67.5, 13)], float); u = []
    for x, y in E: a = np.linspace(0, 125, 500); R = f(np.stack([a, np.full(500, y - 1.5)], 1)); X = R * np.sin(a / K); k = np.argmax(X >= x) if (X >= x).any() else int(np.argmax(X)); u.append(a[k])
    eu = np.r_[u, 116, 134, 152, 176, 206, 246]; ev = np.r_[E[:, 1] - 1.5, 11, -8, -27, -40, -47, -49]; o = np.argsort(eu); keep = np.r_[True, np.diff(eu[o]) > .5]; line = PC(eu[o][keep], ev[o][keep]); a = np.linspace(-np.pi * K, np.pi * K, 241); t = np.r_[np.linspace(0, .06, 7), np.linspace(.08, 1, 60)]; lo = line(np.abs(a)); V = []
    at = lambda u, v: (lambda R: np.stack([R * np.sin(u / K), v, AXV(v) + R * np.cos(u / K)], 1))(f(np.stack([np.clip(u, -np.pi * K, np.pi * K), np.clip(v, -170, 98.8)], 1)))
    for q in t:  # up from the edge to the crown, each point pushed out square to the head
        v = lo + (98.6 - lo) * np.sin(q * np.pi / 2); p = at(a, v); c = np.cross(at(a + 1.5, v) - at(a - 1.5, v), at(a, np.minimum(v + 1.2, 98.8)) - at(a, v - 1.2)); c /= np.linalg.norm(c, axis=1, keepdims=True); c = c * (1 - sm(.75, 1, q)) + np.array([0, 1., 0]) * sm(.75, 1, q)
        lift = -.6 + 2.6 * sm(0, .02, q) + (4.5 + 2.5 * sm(60, 150, np.abs(a))) * sm(.05, .55, q) + .14 * np.sin(q * 26 + np.abs(a) * .012) * sm(.05, .2, q) * sm(1, .7, q); V.append(p + c * np.asarray(lift)[:, None])
    V = np.array(V); n = len(a); F = [w for i in range(len(t) - 1) for j in range(n - 1) for q in [i * n + j] for w in ([q, q + 1, q + n + 1], [q, q + n + 1, q + n])]; top = V[-1].mean(0) + [0, 1.6, 0]; k = V.shape[0] * n; F += [[(len(t) - 1) * n + j, (len(t) - 1) * n + j + 1, k] for j in range(n - 1)]; hem = V[2]; return np.r_[V.reshape(-1, 3), top[None]], F, V[1] + (V[1] - V[1].mean(0)) / np.linalg.norm(V[1] - V[1].mean(0), axis=1, keepdims=True) * .35


def build(mesh, mat, M, B, mode, hair):
    clay = mode == 'clay'; g = (.42, .42, .43); T = np.load(DIR + 'tone.npz'); O = eyes(mesh, mat, M, B, clay, T['chest']); W, F, uv = ear(); m = mat('ear', g, .5) if clay else mat('ear', r=.55, img=DIR + 'ear.png', sss=.12)
    for s in (1, -1): O.append(mesh('ear', W * [s, 1, 1], F if s > 0 else [f[::-1] for f in F], m, uv))
    V, F = lashes(M); O.append(mesh('lash', V, F, mat('lash', (.004, .003, .003), .5)))
    if hair == 'wrap':
        cloth = mat('wrap', (.013, .013, .014) if not clay else (.3, .3, .31), .85, spec=.3); V, F, hem = wrap(B); O.append(mesh('wrap', V, F, cloth)); v, F = tube(hem, .95, 8); O.append(mesh('hem', v, F, cloth))
    else:
        h = np.load(DIR + f'hair_{hair}.npz'); pic = ROOT + ('curl.png' if hair == 'afro' else 'strand.png'); dark = mat('hair', (.25, .25, .26), .5) if clay else mat('hair', r=.40, img=pic, bump=pic, spec=.42); fine = mat('fine', (.25, .25, .26), .5) if clay else mat('fine', (.012, .008, .006), .5, spec=.2)
        for k in [k[:-2] for k in h.files if k.endswith('_V')]: V = h[k + '_V']; O.append(mesh(k, V, h[k + '_F'], fine if k in ('fuzz', 'shell') else dark, h[k + '_T'], kind='braids' if V[:, 1].min() < -90 else 'head'))
    (Vs, Fs), (Vc, Fc), C = body.tee(); flesh = mat('chest', tuple(T['chest']) if not clay else g, .5, sss=.12); cl = mat('tee', (.62, .57, .49) if not clay else (.5, .5, .5), .9, spec=.15); O.append(mesh('chest', Vs, Fs, flesh, kind='body')); O.append(mesh('tee', Vc, Fc, cl, kind='body')); v, F = tube(C, 2.4, 10); O.append(mesh('collar', v, F, cl, kind='body'))
    A = spline(body.ARM, 14, False); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))]; r = np.interp(A[:, 1], body.ARM[::-1, 1], body.ARMR[::-1]); cap = np.array([[-20, 20, 0], [-13, 13, 0], [-6, 6, 0.]]); cut = A[:, 1] > -286
    for s in (1, -1):
        v, F = tube(np.r_[A[:1] + cap, A], np.r_[r[0] * np.array([.42, .74, .92]), r], 40); O.append(mesh('arm', v * [s, 1, 1], F if s > 0 else F[:, ::-1], flesh, kind='body')); q = A[cut]; rr = r[cut] + 1.6 + 4.2 * sm(-190, -286, q[:, 1]); v, F = tube(np.r_[A[:1] + cap, q, q[-1:]], np.r_[(rr[0]) * np.array([.42, .74, .92]), rr, rr[-1] - 2.5], 48); O.append(mesh('sleeve', v * [s, 1, 1], F if s > 0 else F[:, ::-1], cl, kind='body'))
    return O
