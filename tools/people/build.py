"""Make garments: `python build.py [names or parts of names]`. Each one is written to the cache as <name>.npz and a preview picture."""
import os, sys, time, traceback
from multiprocessing import get_context
import numpy as np


def one(name):
    import body
    from bake import Canvas, simplify
    from garments import ALL
    t0 = time.time(); f, meta = ALL[name]; g = meta['sex']
    try:
        s, draw, extra = f(g); meta = {**meta, **extra}; n = s.normals(); area = .5 * np.linalg.norm(np.cross(s.x[s.tri[:, 1]] - s.x[s.tri[:, 0]], s.x[s.tri[:, 2]] - s.x[s.tri[:, 0]]), axis=1).sum(); near = int(np.clip(1500 + area * 1300, 2200, 4200)); low = [simplify(s.tri, s.x, n, [.02] * 3, k, e) for k, e in ((near, .02), (near // 3, .06), (near // 13, .3))]
        C = Canvas(s, int(os.environ.get('TEX', 512)), cover=[(body.collider(g)[1], body.TRI)]); draw(C); tex = C.finish(low[0]); d = body.CACHE / 'garments'; d.mkdir(exist_ok=True)
        import pickle; keep = dict(name=name, meta=meta, x=s.x, uv=s.uv, tri=s.tri, piece=s.piece, weld=s.weld, names=s.names, n=n, atlas=C.atlas(), low=low, tex=tex, scale=C.scale); (d / f'{name}.pkl').write_bytes(pickle.dumps(keep)); return name, f'{time.time() - t0:.1f}s  {len(s.x)} points, levels {[len(l) for l in low]}, {C.scale:.0f} px/m'
    except Exception: return name, 'FAILED\n' + traceback.format_exc(limit=6)


def look(name, turns=(20, 65, 180), size=(400, 560), others=()):
    """Preview: the light mesh with its texture, on the grey form."""
    import pickle, body
    from quick import Scene
    import mh; from mh import BI; W = mh.W22[:mh.BODY]; shown = W[:, [BI[b] for b in ('head', 'neck', 'forearm.L', 'forearm.R', 'hand.L', 'hand.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R', 'toe.L', 'toe.R')]].sum(1) > .5; T = body.TRI[shown[body.TRI].any(1)]; out = []; load = lambda n: pickle.loads((body.CACHE / 'garments' / f'{n}.pkl').read_bytes()); G = load(name); g = G['meta']['sex']; form = body.collider(g)[1]; lo, hi = G['x'][np.unique(G['low'][0]), 1].min(), G['x'][np.unique(G['low'][0]), 1].max(); mid, h = (lo + hi) / 2, max(hi - lo, .55) + .22
    for a in turns:
        q = Scene(); q.add(form, T, (.10, .085, .08), turn=a)
        for K in (G, *map(load, others)):
            t = K['tex'] / 255.; sh = np.clip(t[..., 2:3] * 1.25, 0, 1.2); base = np.array(COL.get(K['name'], (.50, .48, .45))); tr = np.array((.85, .83, .78)) if base.mean() < .3 else np.array((.12, .12, .13)); im = np.clip((base * (1 - t[..., 3:]) + tr * t[..., 3:]) * sh, 0, 1) ** (1 / 2.2); xy = t[..., :2] * 2 - 1; nm = np.dstack([t[..., :2], np.sqrt(np.clip(1 - (xy ** 2).sum(-1), 0, 1)) * .5 + .5]); q.add(K['x'], K['low'][0], (1, 1, 1), nrm=K['n'], uv=K['atlas'], image=im, normal=nm, turn=a, gloss=.1)
        out.append(q.shoot((0, mid + .05, 6), (0, mid, 0), np.degrees(2 * np.arctan(h / 2 / 6)), size))
    return out


COL = {}


def picture(args): return look(*args)


if __name__ == '__main__':
    from garments import ALL
    want = sys.argv[1:]; names = [n for n in ALL if not want or any(w in n for w in want)]
    with get_context('fork').Pool(int(os.environ.get('JOBS', 4))) as pool:
        ok = []
        for n, msg in pool.imap_unordered(one, names): print(n, msg, flush=True); 'FAILED' in msg or ok.append(n)
        from quick import sheet
        ok.sort(key=names.index); ims = pool.map(picture, [(n,) for n in ok])
        for k in range(0, len(ok), 6): sheet(os.environ.get('OUT', 'shots/garments') + f'{k // 6}.jpg', [i for q in ims[k:k + 6] for i in q], 6)
    print('shown in this order:', ' '.join(ok))
