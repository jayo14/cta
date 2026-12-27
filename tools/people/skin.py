"""The skin people show: head, neck and neckline on one chart, arms and legs on another, with their painting.

Only what clothes leave free is made: there is no bare torso anywhere in the game's files."""
import pickle
import numpy as np
import scipy.ndimage as nd
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
import shapely
import body, mh
from bake import ao, pack
from mh import BI, BODY, W22, smooth
from quick import _raster

Q = body.q_body
UQ = mh.QUVS[(mh.QUADS < BODY).all(1)]


def noise(q, freq, seed=0, octaves=1):
    """Value noise in space, -1 to 1."""
    out = 0
    for o in range(octaves):
        g = np.random.default_rng(seed + o).uniform(-1, 1, (32, 32, 32)); f = q * freq * 2 ** o + 11.3 * o; i = np.floor(f).astype(int); u = f - i; u = u * u * (3 - 2 * u); r = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): r = r + (u[:, 0] if a else 1 - u[:, 0]) * (u[:, 1] if b else 1 - u[:, 1]) * (u[:, 2] if c else 1 - u[:, 2]) * g[(i[:, 0] + a) % 32, (i[:, 1] + b) % 32, (i[:, 2] + c) % 32]
        out = out + r * .5 ** o
    return out


def _islands():
    n = len(mh.UVS); e = np.concatenate([UQ[:, [0, 1]], UQ[:, [1, 2]], UQ[:, [2, 3]]]); lab = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)))[1][UQ[:, 0]]; _, c = np.unique(lab, return_inverse=True); return c


ISL = _islands()  # 0 head, 1 inner mouth, 2 torso with limbs, 3 and 6 eye sockets, 4 and 7 hands, 5 and 8 feet
NEXT = sp.coo_matrix((np.ones(len(Q) * 8), (Q[:, [0, 1, 2, 3, 1, 2, 3, 0]].ravel(), Q[:, [1, 2, 3, 0, 0, 1, 2, 3]].ravel())), shape=(BODY, BODY)).tocsr()


def rings():
    """Steps along the mesh outwards from the line of the mouth and from the rims of the eye sockets."""
    p = body.figure('male')[:BODY]; f0 = np.zeros(BODY, bool); f0[Q[ISL == 0]] = True; o = np.zeros(BODY, bool); o[Q[(ISL == 1) | (ISL == 3) | (ISL == 6)]] = True; seam = f0 & o; out = []; A = NEXT.multiply(f0[:, None]).tocsr()
    for m, k in ((seam & (p[:, 1] < 1.62), 16), (seam & (p[:, 1] > 1.63), 14)):
        ring = np.full(BODY, 99.0); cur = m; ring[cur] = 0
        for r in range(1, k): nx = (A @ cur.astype(float) > 0) & (ring == 99) & f0; ring[nx] = r; cur = nx
        out.append(ring)
    return out


LIP, LID = rings()


def zones(g):
    """Quads of the two charts."""
    p = body.figure(g)[:BODY]; J = body.pose(g).J; c = p[Q].mean(1); W = W22[:BODY]; w = lambda *b: W[Q][..., [BI[k] for k in b]].sum(-1).mean(1); from tailor import landmarks; hp = landmarks(g)['hps']
    neck = (ISL == 2) & (np.abs(c[:, 0]) < .150) & (c[:, 1] > hp[1] - np.where(c[:, 2] > hp[2], .128, .115)); sh = np.array([J[BI['upperarm.L']] * [s, 1, 1] for s in (1, -1)]); near = np.min([np.linalg.norm(c - q, axis=1) for q in sh], 0)
    arm = np.isin(ISL, (4, 7)) | ((ISL == 2) & ((w('upperarm.L', 'forearm.L', 'hand.L', 'upperarm.R', 'forearm.R', 'hand.R') > .35) | ((near < .115) & (np.abs(c[:, 0]) > (.135 if g == 'male' else .118))))) & ~neck
    crotch = p[(np.abs(p[:, 0]) < .01) & (p[:, 1] < J[BI['hips'], 1]) & (np.abs(p[:, 2] - J[BI['hips'], 2]) < .05), 1].min(); leg = np.isin(ISL, (5, 8)) | ((ISL == 2) & (c[:, 1] < crotch - .07) & (w('hand.L', 'hand.R', 'forearm.L', 'forearm.R') < .1))
    return (ISL == 0) | neck, arm, leg


def unwrap(p, quads, seam, weight, iterations=60):
    """Blender's least-stretch unwrap of one patch. `seam`: rule on the two ends of an edge."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); used, q = np.unique(quads, return_inverse=True); q = q.reshape(-1, 4); me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in p[used]], [], [[int(k) for k in f] for f in q]); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    e = np.array([(a.vertices[0], a.vertices[1]) for a in me.edges]); s = seam(p[used][e[:, 0]], p[used][e[:, 1]])
    for a, k in zip(me.edges, s): a.use_seam = bool(k)
    vg = ob.vertex_groups.new(name='w'); [vg.add([i], float(w), 'REPLACE') for i, w in enumerate(weight[used])]; me.uv_layers.new(name='u'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.0); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', iterations=iterations, use_weights=True, weight_group='w', weight_factor=4.0, no_flip=False, margin=0.0); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.zeros(len(me.loops) * 2); ob.data.uv_layers['u'].data.foreach_get('uv', uv); return uv.reshape(-1, 4, 2)


class Skin:
    """Vertices split along chart seams: `src` MakeHuman vertex, `uv`, `chart` (0 head, 1 limbs), triangles, and mirrored limbs sharing one side's pixels."""


def _split(quads, uvq, chart, src, uv, ch, tri):
    key = np.c_[quads.ravel(), np.round(uvq.reshape(-1, 2) * 1e6).astype(np.int64)]; u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); n = sum(map(len, src)); src.append(u[:, 0].astype(int)); uv.append(uvq.reshape(-1, 2)[first]); ch.append(np.full(len(u), chart)); tri.append(mh.tris(inv.reshape(-1, 4)) + n)


def build():
    f = body.CACHE / 'skin-charts.pkl'
    if f.exists(): return pickle.loads(f.read_bytes())
    pm, pf = body.figure('male')[:BODY], body.figure('female')[:BODY]; hm, am, lm = zones('male'); hf, af, lf = zones('female'); head = hm | hf; arm = (am | af) & ~head; leg = lm | lf; p = (pm + pf) / 2
    q = Q[head]; top_ = p[:, 1].max(); mid = np.abs(pm[:, 0]) < 1e-4; hd = body.pose('male').J[BI['head']]
    back = lambda a, b: (np.abs(a[:, 0]) < 1e-3) & (np.abs(b[:, 0]) < 1e-3) & ((a[:, 2] < -.0) | (a[:, 1] > top_ - .012)) & ((b[:, 2] < -.0) | (b[:, 1] > top_ - .012))
    face = smooth(.0, .05, p[:, 2]) * smooth(top_ - .25, top_ - .19, p[:, 1]) * smooth(top_ - .02, top_ - .06, p[:, 1]) * smooth(.085, .055, np.abs(p[:, 0])); w = .12 + .88 * face
    uvq = unwrap(p, q, back, w); src, uv, ch, tri = [], [], [], []; lo, hi = uvq.reshape(-1, 2).min(0), uvq.reshape(-1, 2).max(0); _split(q, (uvq - lo) / (hi - lo).max(), 0, src, uv, ch, tri)
    # limbs: MakeHuman's own flat shapes, brought to metres; the right side uses the left side's pixels
    left = np.where((arm | leg) & (p[Q].mean(1)[:, 0] > 0))[0]; base = mh.B['positions'].reshape(-1, 3)[:BODY]; twin = cKDTree(base * [-1, 1, 1]).query(base)[1]; near = {tuple(sorted(x)): k for k, x in enumerate(Q)}; right = np.array([near[tuple(sorted(twin[Q[k]]))] for k in left]); group = np.where(arm[left], 0, 10) + ISL[left]; quv = np.zeros((len(left), 4, 2)); rings_, names = [], []
    part = np.zeros(len(left), int)
    for g in np.unique(group):
        m = group == g; U = mh.UVS[UQ[left[m]]]; X = p[Q[left[m]]]; k = np.sqrt(np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 3] - X[:, 0]), axis=1).sum() / np.abs(np.cross(np.c_[U[:, 1] - U[:, 0], np.zeros(len(U))], np.c_[U[:, 3] - U[:, 0], np.zeros(len(U))])[:, 2]).sum()); U = (U - U.reshape(-1, 2).min(0)) * k; poly = shapely.union_all([shapely.Polygon(a).buffer(1e-5) for a in U]); poly = max(poly.geoms, key=lambda a: a.area) if poly.geom_type == 'MultiPolygon' else poly; quv[m] = U; part[m] = len(rings_); rings_.append(np.array(poly.exterior.coords)[:-1]); names.append((int(g), int(m.sum())))
    fine = [2.0 if n[0] % 10 in (4, 7) else 1.25 if n[0] % 10 in (5, 8) else .8 for n in names]; sc, M = pack(rings_, 512, fine)
    for k, A in enumerate(M): m = part == k; quv[m] = (quv[m] @ A[:, :2].T + A[:, 2]) / 512
    _split(Q[left], quv, 1, src, uv, ch, tri); order = np.array([[list(twin[Q[a]]).index(v) for v in Q[b]] for a, b in zip(left, right)]); _split(Q[right], np.take_along_axis(quv, order[..., None], 1), 1, src, uv, ch, tri)
    s = Skin(); s.src, s.uv, s.chart, s.tri = np.concatenate(src), np.concatenate(uv), np.concatenate(ch), np.concatenate(tri); s.names = names; s.scale = sc; s.lip, s.lid = LIP[s.src], LID[s.src]; f.write_bytes(pickle.dumps(s)); return s


class Paper:
    """One chart as pixels: for every pixel the surface point under it."""
    def __init__(s, x, n, tri, uv, N, grow=6):
        px = np.c_[uv * N - .5, np.ones(len(uv))]; idn = np.full((N, N), -1); ba = np.zeros((N, N, 3)); z = np.full((N, N), 1e9)
        c = px[tri][:, :, :2].mean(1, keepdims=True); big = px[tri][:, :, :2]; v = big - c; big = c + v * (1 + 1.1 / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), .5)); P = np.c_[big.reshape(-1, 2), np.full(len(tri) * 3, 2.0)]; P2 = np.c_[px[tri].reshape(-1, 3)]; T = np.arange(len(tri) * 3).reshape(-1, 3); _raster(P, T, z, idn, ba, N, N); _raster(P2, T, z, idn, ba, N, N)
        s.N, s.on = N, idn >= 0; yy, xx = np.where(s.on); k = idn[yy, xx]; T = tri[k]; A, B, C = px[T[:, 0], :2], px[T[:, 1], :2], px[T[:, 2], :2]; d = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (B[:, 1] - A[:, 1]); d = np.where(np.abs(d) < 1e-9, 1e-9, d); V = ((xx - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (yy - A[:, 1])) / d; W = ((B[:, 0] - A[:, 0]) * (yy - A[:, 1]) - (xx - A[:, 0]) * (B[:, 1] - A[:, 1])) / d; b = np.clip(np.stack([1 - V - W, V, W], 1), 0, None); b /= b.sum(1, keepdims=True)
        s.yy, s.xx, s.T, s.b = yy, xx, T, b; s.q = s.mix(x); m = s.mix(n); s.n = m / np.linalg.norm(m, axis=1, keepdims=True); e1, e2 = x[T[:, 1]] - x[T[:, 0]], x[T[:, 2]] - x[T[:, 0]]; nn = np.cross(e1, e2); a2 = (nn ** 2).sum(1, keepdims=True) + 1e-18; g1, g2 = np.cross(e2, nn) / a2, np.cross(nn, e1) / a2
        d1, d2 = B - A, C - A; Gu, Gv = g1 * d1[:, :1] + g2 * d2[:, :1], g1 * d1[:, 1:] + g2 * d2[:, 1:]; s.L = np.maximum(np.linalg.norm(Gu, axis=1), np.linalg.norm(Gv, axis=1)); s.fill = nd.distance_transform_edt(~s.on, return_distances=False, return_indices=True)

    def mix(s, a): return (np.asarray(a)[s.T] * (s.b if np.ndim(a) == 1 else s.b[..., None])).sum(1)

    def layer(s, h, shade, mask, soft=.5):
        """Heights (metres), shade (1 plain) and mask to the game's four channels."""
        N = s.N; H = np.zeros((N, N)); H[s.yy, s.xx] = h; H = H[s.fill[0], s.fill[1]]; H = nd.gaussian_filter(H, soft) if soft else H; gx = np.zeros((N, N)); gy = np.zeros((N, N)); gx[:, 1:-1] = (H[:, 2:] - H[:, :-2]) / 2; gy[1:-1] = (H[2:] - H[:-2]) / 2; k = np.minimum(s.L, 9000)
        c = np.stack([-gx[s.yy, s.xx] * k, -gy[s.yy, s.xx] * k, np.ones(len(h))], 1); c /= np.linalg.norm(c, axis=1, keepdims=True); return s.image(np.stack([c[:, 0] * .5 + .5, c[:, 1] * .5 + .5, np.clip(shade, 0, 1.25) / 1.25, mask], 1))

    def image(s, v): out = np.zeros((s.N, s.N, v.shape[1])); out[s.yy, s.xx] = v; return np.round(np.clip(out[s.fill[0], s.fill[1]], 0, 1) * 255).astype(np.uint8)


def paint_limbs(g, N=512):
    """Arms, hands, legs and feet: darker knuckles, elbows and knees, pale palms and soles (mask to about a half), nails (mask full)."""
    k = build(); p = body.figure(g)[:BODY]; n = mh.normals(p, body.TRI); P = Paper(p[k.src], n[k.src], k.tri[(k.chart[k.tri[:, 0]] == 1) & (p[k.src][k.tri][:, :, 0].mean(1) > 0)], k.uv, N); q, nn = P.q, P.n; W = P.mix(W22[k.src]); hand, foot = W[:, BI['hand.L']], W[:, BI['foot.L']] + W[:, BI['toe.L']]; J = body.pose(g).J; v = body.raw(g); T = body.pose(g)
    at = lambda name: T.apply(((mh.joint(v, name) - T.off) * T.k)[None], np.eye(22)[[BI['hand.L' if name.startswith('finger') else 'toe.L']]])[0]
    sh = .55 + .48 * smooth(.02, .7, P.mix(ao(p, n, body.TRI, rays=48, size=360)[k.src])); sh *= 1 + .05 * noise(q, 26, 3, 2) + .03 * noise(q, 130, 4); h = noise(q, 700, 1) * .00003; mask = np.zeros(len(q))
    # the palm faces the thigh; its normal is found from the knuckles
    a, b, w = at('finger2-1.L____head'), at('finger5-1.L____head'), J[BI['hand.L']]; palm = np.cross(a - w, b - w); palm /= np.linalg.norm(palm); palm = palm if palm @ (at('finger3-3.L____tail') - (a + b) / 2 + (a + b) / 2 - w - .9 * ((a + b) / 2 - w)) > 0 or True else -palm; palm = -palm if palm[0] > 0 else palm
    pale = smooth(.1, .6, nn @ palm) * smooth(.5, .9, hand); sole = smooth(.35, .8, -nn[:, 1]) * smooth(.4, .8, foot) * (q[:, 1] < .05); mask = np.maximum(pale, sole) * .5; crease = np.exp(-((noise(q, 40, 9)) / .10) ** 2) * pale; h -= crease * .00012; sh *= 1 - .10 * crease
    for f in range(1, 6):
        js = [at(f'finger{f}-{i}.L____head') for i in ((2, 3) if f == 1 else (1, 2, 3))]; tip = at(f'finger{f}-3.L____tail'); d = tip - js[-1]; L = np.linalg.norm(d); d /= L; up = -palm - d * (-palm @ d); up /= np.linalg.norm(up); up = up if f > 1 else up * .3 + np.cross(d, up) * -.95; up /= np.linalg.norm(up); side = np.cross(d, up)
        for j in js: r = q - j; back = smooth(.1, .6, nn @ (-palm)); fold = np.exp(-((r @ d) / .0055) ** 2) * (np.linalg.norm(r, axis=1) < .016); sh *= 1 - .22 * fold * back * hand; h -= .00010 * fold * back * np.cos((r @ d) / .0022 * np.pi)
        r = q - tip; al, la = r @ d, r @ side; wide = .0056 if f == 1 else .0046 if f < 5 else .0038; e = (np.abs(la) / wide) ** 3 + (np.abs(al + .0045) / (.0072 if f == 1 else .0062)) ** 3; nail = smooth(1.12, .92, e) * (nn @ up > .30) * (np.linalg.norm(r, axis=1) < .02); mask = np.where(nail > .5, 1, mask); sh *= 1 - .25 * np.exp(-((e - 1.05) / .16) ** 2) * (nn @ up > .25) * (np.linalg.norm(r, axis=1) < .018); h += nail * .0002
    for f in range(1, 6): t = at(f'toe{f}-{2 if f == 1 else 3}.L____tail'); r = q - t; wide = .0075 if f == 1 else .0040; e = (np.abs(r[:, 0] - .0) / wide) ** 3 + (np.abs(r[:, 2] + .004) / (.0070 if f == 1 else .0042)) ** 3; near = (np.linalg.norm(r, axis=1) < .022) & (nn[:, 1] > .45); mask = np.where((e < 1) & near, 1, mask); sh *= 1 - .22 * np.exp(-((e - 1.1) / .2) ** 2) * near
    for j, r_, ax in (('forearm.L', .034, -1), ('shin.L', .050, 1)): d = np.linalg.norm(q - J[BI[j]], axis=1); face = smooth(.1, .8, nn[:, 2] * ax); sh *= 1 - .13 * np.exp(-(np.maximum(0, d - .02) / r_) ** 2) * face
    return P.layer(h, sh, mask, .5)
