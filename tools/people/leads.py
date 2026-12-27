"""The two leads' own faces, carried over from the owner's sculpts: our head mesh is wrapped onto each sculpt's face.

That way Dare and Favour keep their looks and still blink, talk, change hair and wear everything everybody else wears."""
import io, json, struct
from functools import lru_cache
from pathlib import Path
import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from PIL import Image
import body, faces, mh, skin
from mh import BI, BODY, smooth
from skin import LID, LIP

FIT = {}
GLB = Path(__file__).resolve().parents[2] / 'apps/client/public/assets/characters/protagonist'
# measured on the sculpts (tools/characters/build_protagonists.py): corners and lids of the eyes, the mouth
MARKS = {
    'male': dict(tall=1.78, inner=(.0172, 1.637), outer=(.0503, 1.6365), top=1.6396, bottom=1.6280, mouth=(.0355, 1.5648, 1.5712, 1.5478)),
    'female': dict(tall=1.68, inner=(.0183, 1.558), outer=(.049, 1.5592), top=1.5620, bottom=1.5512, mouth=(.0265, 1.4925, 1.4992, 1.4778)),
}


def read(path, name):
    d = path.read_bytes(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; kinds = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = wide[a['type']]; return np.frombuffer(b, kinds[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    m = next(m for m in j['meshes'] if m['name'] == name)['primitives'][0]; at = m['attributes']; mat = j['materials'][m['material']]; tex = j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]; im = j['images'][tex['extensions']['EXT_texture_webp']['source']]; v = j['bufferViews'][im['bufferView']]; pic = np.asarray(Image.open(io.BytesIO(b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB'), float) / 255
    return acc(at['POSITION']).astype(float), acc(at['NORMAL']).astype(float), acc(at['TEXCOORD_0']).astype(float), acc(m['indices']).reshape(-1, 3).astype(int), pic


@lru_cache(None)
def sculpt(g):
    """The head of the sculpt, in our figure's metres: dense points, normals and colours."""
    p, n, uv, t, pic = read(GLB / f'{g}.glb', 'skin_body'); k = body.TALL[g] / MARKS[g]['tall']; keep = p[t][:, :, 1].min(1) > MARKS[g]['mouth'][1] - .11; t = t[keep]; rng = np.random.default_rng(0); area = .5 * np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1); c = np.clip((area / .0008 ** 2).astype(int), 2, 60); i = np.repeat(np.arange(len(t)), c); w = rng.dirichlet((1, 1, 1), len(i)); mix = lambda a: np.einsum('nk,nkj->nj', w, a[t[i]]); P, N, U = mix(p), mix(n), mix(uv); H, W = pic.shape[:2]; C = pic[np.clip((U[:, 1] * H).astype(int), 0, H - 1), np.clip((U[:, 0] * W).astype(int), 0, W - 1)]
    return P * k, N / np.linalg.norm(N, axis=1, keepdims=True), C, k


def front(P, x, y, r=.0025):
    """The sculpt's surface seen from the front at x, y."""
    m = np.hypot(P[:, 0] - x, P[:, 1] - y) < r; return np.array([x, y, P[m, 2].max()])


@lru_cache(None)
def shape(g):
    """Our posed vertices with the lead's face. Same numbering as `faces.head`."""
    base = faces.head(g); v = base[:BODY]; P, N, C, k = sculpt(g); m = MARKS[g]; F = skin.ISL == 0; f0 = np.zeros(BODY, bool); f0[skin.Q[F]] = True; w = faces._headness(g)[:BODY]; use = np.where(w > 0)[0]; num = np.full(BODY, -1); num[use] = np.arange(len(use))
    # pairs of points that must meet
    le, _, mo = faces._loops(); eye = v[le]; lid = np.where((LID == 3) & (v[:, 0] > 0))[0]; a, b = lid[np.argmin(v[lid, 0])], lid[np.argmax(v[lid, 0])]; mid = (v[a, 0] + v[b, 0]) / 2; near = lid[np.argsort(np.abs(v[lid, 0] - mid))[:6]]; up, dn = near[np.argmax(v[near, 1])], near[np.argmin(v[near, 1])]; ex = (m['inner'][0] + m['outer'][0]) / 2
    mc = mo[np.argmax(v[mo, 0])]; l8 = np.where((LIP == 8) & (np.abs(v[:, 0]) < .004))[0]; lt, lb = l8[np.argmax(v[l8, 1])], l8[np.argmin(v[l8, 1])]; mid0 = np.abs(v[:, 0]) < .003; band = mid0 & f0 & (v[:, 1] < eye[:, 1].mean()) & (v[:, 1] > v[mo, 1].mean()); nose = np.where(band)[0][np.argmax(v[band, 2])]; S0 = P[np.abs(P[:, 0]) < .003]; sn = S0[(S0[:, 1] < m['bottom'] * k) & (S0[:, 1] > m['mouth'][2] * k)]; sn = sn[sn[:, 2].argmax()]
    # the point of the chin: on the middle line below the lips, where the skin faces half down and half forward
    nv = mh.normals(v, body.TRI); way = np.array([0, -.6, .8]); below = np.where(mid0 & f0 & (v[:, 1] < v[lb, 1] - .006) & (v[:, 1] > v[lb, 1] - .05) & (v[:, 2] > v[lb, 2] - .04))[0]; chin = below[np.argmax(nv[below] @ way)]; near0 = np.abs(P[:, 0]) < .003; far = near0 & (P[:, 1] < (m['mouth'][3] - .006) * k) & (P[:, 1] > (m['mouth'][3] - .05) * k) & (P[:, 2] > sn[2] - .06); sc = np.median(P[far][np.argsort(-(N[far] @ way))[:40]], 0)
    q = [(a, front(P, m['inner'][0] * k, m['inner'][1] * k)), (b, front(P, m['outer'][0] * k, m['outer'][1] * k)), (up, front(P, ex * k, m['top'] * k)), (dn, front(P, ex * k, m['bottom'] * k)), (mc, front(P, m['mouth'][0] * k * .97, m['mouth'][1] * k)), (lt, front(P, 0, m['mouth'][2] * k)), (lb, front(P, 0, m['mouth'][3] * k)), (nose, sn), (chin, sc)]
    # bring the sculpt to our size and place first
    A0 = np.array([v[i] for i, _ in q] + [v[i] * [-1, 1, 1] for i, _ in q]); B0 = np.array([t for _, t in q] + [t * [-1, 1, 1] for _, t in q]); ca, cb = A0.mean(0), B0.mean(0); z = ((A0 - ca) * (B0 - cb)).sum() / ((B0 - cb) ** 2).sum(); move = lambda x: (x - cb) * z + ca; P = move(P); q = [(i, move(t)) for i, t in q]; print(g, 'scale', round(z, 3), 'gaps mm', [round(float(np.linalg.norm(v[i] - t)) * 1000, 1) for i, t in q])
    twin = cKDTree(v * [-1, 1, 1]).query(v)[1]; ids = [i for i, _ in q] + [twin[i] for i, _ in q if abs(v[i, 0]) > .005]; to = [t for _, t in q] + [t * [-1, 1, 1] for i, t in q if abs(v[i, 0]) > .005]; ids, to = np.array(ids), np.array(to)
    e = mh.edges(body.TRI); e = e[(num[e] >= 0).any(1)]; n = len(use); inner = (num[e] >= 0).all(1); ei, ej = num[e[inner, 0]], num[e[inner, 1]]; one = np.where(num[e[~inner, 0]] >= 0, num[e[~inner, 0]], num[e[~inner, 1]]); L = sp.coo_matrix((np.ones(len(ei)), (ei, ej)), shape=(n, n)); L = L + L.T; L = sp.diags(np.asarray(L.sum(1)).ravel() + np.bincount(one, minlength=n) * 4) - L  # tied to the unmoved neck at its lower edge
    hairy = C.max(1) < .20; bare = ~hairy; tree = cKDTree(P[bare]); Pb, Nb = P[bare], N[bare]; D = np.zeros((n, 3)); mark = np.zeros(n); goal = np.zeros((n, 3)); mark[num[ids]] = 1; goal[num[ids]] = to - v[ids]; ear = np.abs(v[use, 0]) > (.066 if g == 'male' else .064)
    fit = f0[use] & (LID[use] > 4) & (LIP[use] > 2) & ~ear & (w[use] > .15); front_ = fit & (v[use, 2] > .045) & (np.abs(v[use, 0]) < .06) & (v[use, 1] < eye[:, 1].mean() + .04)
    for step, (lam, reach) in enumerate(((60, 0), (20, .02), (8, .014), (4, .010), (2, .008), (1, .006), (.4, .006), (.15, .005), (.06, .005), (.03, .004), (.02, .004), (.02, .004))):
        X = v.copy(); X[use] += D; W = np.zeros(n); T = np.zeros((n, 3))
        if reach:
            nn = mh.normals(X, body.TRI)[use]; d, i = tree.query(X[use], k=12); ok = ((Nb[i] * nn[:, None]).sum(2) > .55); d = np.where(ok, d, 9); j = d.argmin(1); r = np.arange(n); hit = fit & (d[r, j] < reach); c = Pb[i[r, j]]; off = ((c - X[use]) * nn).sum(1, keepdims=True) * nn; W[hit] = 1; T[hit] = (D + off * .9 + (c - X[use] - off) * .15)[hit]
        pull = mark * (30 if step < 3 else 1.5 if step < 7 else .1); A = sp.diags(W + pull) + lam * (L + .15 * L @ L); B = W[:, None] * T + pull[:, None] * goal; D = splu(A.tocsc()).solve(B)
    out = base.copy(); out[use] += D
    for sx in (1, -1):  # the sculpts have fuller ears
        j = np.where(f0 & (np.abs(v[:, 0]) > .070) & (np.sign(v[:, 0]) == sx) & (np.abs(v[:, 2] - v[use, 2].mean() * 0 - body.pose(g).J[BI['head'], 2]) < .05))[0]; c = out[j].mean(0); c[0] = np.abs(out[j, 0]).min() * sx; s_ = smooth(.070, .078, np.abs(v[j, 0]))[:, None]; out[j] = out[j] + (out[j] - c) * [.06, .17, .17] * s_
    far = cKDTree(Pb).query(out[use][front_])[0]; global FIT; FIT[g] = move; print(f'{g}: mean distance from the sculpt {far.mean() * 1000:.2f} mm, worst {np.percentile(far, 95) * 1000:.2f} mm'); return out


def eyes(g, rings, segs):
    """The plain eyeballs moved into the lead's sockets."""
    X, U, T = faces.eyes(g, faces.raw(g), rings, segs); X = X.copy(); s, b = shape(g)[:BODY], faces.head(g)[:BODY]
    for i, sx in zip(faces._loops()[:2], (1, -1)): m = np.sign(X[:, 0]) == sx; k = np.ptp(s[i, 0]) / np.ptp(b[i, 0]); c = b[i].mean(0); X[m] = s[i].mean(0) + (X[m] - c) * k
    return X, U, T


@lru_cache(None)
def tone(g):
    """The sculpt's own skin, lip and hair colours."""
    P, N, C, k = sculpt(g); m = MARKS[g]; f = (N[:, 2] > .6) & (np.abs(P[:, 0]) < .045) & (P[:, 1] > m['mouth'][1] * k + .012) & (P[:, 1] < m['inner'][1] * k - .012); lips = (N[:, 2] > .2) & (np.abs(P[:, 0]) < m['mouth'][0] * k * .6) & (P[:, 1] < m['mouth'][1] * k - .003) & (P[:, 1] > m['mouth'][3] * k + .003) & (P[:, 2] > P[f, 2].max() - .05); h = C.max(1) < .16; hx = lambda c: '%02x%02x%02x' % tuple(np.round(c * 255).astype(int)); return hx(np.median(C[f], 0)), hx(np.median(C[lips], 0)), hx(np.median(C[h], 0))
