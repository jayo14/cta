"""Three 14-inch laptops at their published sizes. Run: luigi venv python build.py [out_dir]

Sizes, width x depth x height in mm: MacBook Pro 14 (2021) 312.6 x 221.2 x 15.5 (support.apple.com/en-us/111902);
HP EliteBook 840 G8 323.4 x 214.6 x 17.9 (HP data sheet); ThinkPad T14 Gen 2 329 x 227 x 17.9 (Lenovo PSREF).
The badges are our own (a mango, "EX", "TINKA"); no maker's mark is used.
Game axes: the user sits at +Z, the hinge is at the back (-Z), the desk is y = 0. Two nodes: `base`, and `lid`, whose
origin is the hinge: turn it about X to open. `closed` is a light version of the whole thing for looking into a bag.
"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'bags'))
import build as B
import numpy as np, bpy

BODY, DARK, KEY, SCREEN, EDGE, RED, BADGE = 'body', 'dark', 'key', 'screen', 'edge', 'red', 'badge'
SPECS = {
    'mango': dict(w=.3126, d=.2212, h=.0155, lid=.0048, r=.0125, body=(.46, .465, .475), key=(.018, .018, .02), deck=(.46, .465, .475)),
    'elite': dict(w=.3234, d=.2146, h=.0179, lid=.0056, r=.0085, body=(.52, .53, .545), key=(.022, .022, .025), deck=(.50, .51, .525)),
    'tinka': dict(w=.3290, d=.2270, h=.0179, lid=.0066, r=.0055, body=(.021, .021, .022), key=(.016, .016, .017), deck=(.024, .024, .025)),
}


def slab(w, d, y0, y1, r, soft, nc=6, cz=0.0):
    """rounded-corner plate; `soft` is the radius of its long edges as (bottom, top)"""
    R = []; a_, b_ = soft
    def ring(i, y): p = B.rr(w, d, r, r, i, nc, 1); return np.stack([p[:, 0], np.full(len(p), y), -(p[:, 1] + d / 2) + cz], 1)
    for a in np.linspace(0, math.pi / 2, 4): R.append(ring(a_ * (1 - math.sin(a)), y0 + a_ * (1 - math.cos(a))))
    for a in np.linspace(0, math.pi / 2, 4): R.append(ring(b_ * (1 - math.cos(a)), y1 - b_ * (1 - math.sin(a))))
    return B.loft(R)


def box(m, mat, x, y, z, w, h, d, bevel=0.0):
    X, Z = w / 2, d / 2; b = bevel
    V = np.array([(sx * (X - q), yy, sz * (Z - q)) for yy, q in ((0, 0), (h - b, 0), (h, b)) for sx, sz in ((1, 1), (-1, 1), (-1, -1), (1, -1))]) + [x, y, z]
    F = [(8, 9, 10, 11)] + [(r * 4 + i, r * 4 + (i + 1) % 4, r * 4 + 4 + (i + 1) % 4, r * 4 + 4 + i) for r in range(2) for i in range(4)] + [(3, 2, 1, 0)]
    m.add(mat, V, F, False)


# rows of key widths, in units, back to front; the last number is how deep the row is
ROWS = {
    'mango': [([1.5] + [1] * 12 + [1], 1.0), ([1] * 13 + [1.5], 1), ([1.5] + [1] * 13, 1), ([1.75] + [1] * 11 + [1.75], 1), ([2.25] + [1] * 10 + [2.25], 1), ([1, 1, 1, 1.25, 5, 1.25, 1, 1, 1, 1], 1)],
    'elite': [([1] * 16, .62), ([1] * 13 + [2], 1), ([1.5] + [1] * 12 + [1.5], 1), ([1.75] + [1] * 11 + [2.25], 1), ([2.25] + [1] * 10 + [2.75], 1), ([1, 1, 1, 1, 5.2, 1, 1, .95, .95, .95, .95], 1)],
    'tinka': [([1] * 16, .62), ([1] * 13 + [2], 1), ([1.5] + [1] * 12 + [1.5], 1), ([1.75] + [1] * 11 + [2.25], 1), ([2.25] + [1] * 10 + [2.75], 1), ([1, 1, 1, 1, 5, 1, 1, 1, 1, 1, 1], .95)],
}


def keys(m, name, y, z0, width, unit=.0190, gap=.0032):
    z = z0
    for row, deep in ROWS[name]:
        k = width / sum(row); x = width / 2; dz = unit * deep # x runs from the user's left (+X) to the right
        for u in row:
            box(m, KEY, x - u * k / 2, y, z + dz / 2, u * k - gap, .0011, dz - gap, .0004); x -= u * k
        z += dz
    return z


def text(m, s, size, at, mat, flip=False):
    """flat lettering lying on a horizontal face, read by the user (or, flipped, by someone facing them)"""
    B.text(m, s, size, (0, 0, 0), 0, .00015, mat); _, V, F, sm = m.parts.pop()
    V = np.stack([-V[:, 0], V[:, 2] * -1, -V[:, 1]], 1) # upright for a reader at +Z looking down
    V[:, 0] *= -1; F = [f[::-1] for f in F]
    if flip: V = V * [-1, 1, -1]
    V[:, 0] *= -1; V[:, 0] *= 1; m.add(mat, V + np.array(at), F, False)


def base(m, name):
    s = SPECS[name]; top = s['h'] - s['lid'] - .0006; w, d = s['w'], s['d']
    soft = {'mango': (.0045, .0008), 'elite': (.0040, .0010), 'tinka': (.0045, .0012)}[name]
    m.add('deck', *slab(w, d, .0012, top, s['r'], soft)); y = top + .0001
    for x in (-1, 1):
        for z in (-1, 1): box(m, DARK, x * (w / 2 - .035), 0, z * (d / 2 - .025), .022, .0016, .008)
    if name == 'mango':
        kw = .272; box(m, KEY, 0, y - .0004, -.0345, kw + .0045, .0005, .1190); keys(m, name, y + .0002, -.0930, kw)
        box(m, EDGE, 0, y - .0005, .0660, .130, .0007, .0800, .0002) # wide glass trackpad
        for sx in (1, -1):
            for i in range(26): box(m, DARK, sx * .1445, y - .0002, -.090 + i * .0042, .0072, .00025, .0012) # speaker grilles beside the keys
    elif name == 'elite':
        kw = .286; box(m, DARK, 0, y - .0004, -.0320, kw + .003, .0005, .1080); keys(m, name, y + .0002, -.0855, kw, .0190)
        box(m, EDGE, 0, y - .0005, .0665, .112, .0007, .0680, .0002)
        for i in range(56): box(m, DARK, -.143 + i * .0052, y - .0002, -.0960, .0030, .00025, .0030) # speaker bar above the keys
        box(m, RED if False else DARK, -.119, y - .0002, .046, .012, .0006, .012) # fingerprint reader
        text(m, 'tuned by BASSLINE', .0036, (-.110, y, .094), DARK)
    else:
        kw = .285; keys(m, name, y - .0002, -.0830, kw, .0190); box(m, DARK, 0, y - .0004, -.0305, kw + .004, .0005, .1090)
        for x, k in ((.0335, .036), (0, .030), (-.0335, .036)): box(m, KEY, x, y, .0360, k - .002, .0014, .0130, .0004) # buttons above the pad
        for x in (.0335, -.0335): box(m, RED, x, y + .0013, .0405, .026, .0003, .0009)
        box(m, EDGE, 0, y - .0004, .0775, .100, .0008, .0640, .0002); m.add(RED, *B.sweep(np.array([(.0143, y - .001, -.0165), (.0143, y + .0022, -.0165)]), (0, 0, 1), B.circle(.0030, 10))) # the red nub
        box(m, DARK, -.133, y - .0002, .060, .010, .0006, .010); text(m, 'TINKA', .0085, (-.137, y, .098), BADGE)
    # sockets along the two sides
    for sx, spec in ((1, [(-.085, .017, .004), (-.055, .009, .003), (-.036, .009, .003), (-.018, .0045, .0035)]), (-1, [(-.085, .015, .005), (-.055, .009, .003), (-.034, .013, .0045), (.0, .022, .0022)])):
        for z, dz, hh in spec: box(m, DARK, sx * (w / 2 - .0006), (.0012 + top) / 2 + .0012 - hh / 2, z, .0016, hh, dz)
    m.add(DARK, *B.sweep(np.array([(-w * .36, top - .0005, -d / 2 + .0035), (w * .36, top - .0005, -d / 2 + .0035)]), (0, 1, 0), B.circle(.0036, 10)))


def lid(m, name, off):
    """drawn closed, in the laptop's own space; `off` = the hinge, taken away so that the lid turns about it"""
    s = SPECS[name]; w, d = s['w'], s['d']; y1 = s['h']; y0 = y1 - s['lid']; n0 = len(m.parts)
    soft = {'mango': (.0008, .0026), 'elite': (.0008, .0022), 'tinka': (.0008, .0016)}[name]
    m.add(BODY, *slab(w, d - .004, y0, y1, s['r'], soft, cz=.002))
    side, topb, bot = {'mango': (.0042, .0055, .010), 'elite': (.0060, .0095, .017), 'tinka': (.0070, .0110, .019)}[name]
    m.add(DARK, *slab(w - .003, d - .008, y0 - .0003, y0 + .0004, s['r'] * .8, (.0001, .0001), cz=.002)) # glass and frame
    zf, zb = d / 2 - topb, -d / 2 + bot; box(m, SCREEN, 0, y0 - .00055, (zf + zb) / 2, w - side * 2, .0003, zf - zb)
    if name == 'mango': box(m, DARK, 0, y0 - .0007, zf - .0028, .027, .0003, .0062) # camera notch
    else: box(m, KEY, 0, y0 - .0005, d / 2 - .0058, .012, .0003, .0036)
    if name == 'mango': # our fruit: a mango with a leaf
        t = np.linspace(0, 2 * math.pi, 40, endpoint=False); X = .0165 * np.cos(t) * (1 + .16 * np.sin(t)); Z = .0205 * np.sin(t); a = .45
        P = np.stack([X * math.cos(a) - Z * math.sin(a), np.full(40, y1 + .0002), X * math.sin(a) + Z * math.cos(a)], 1); m.add(BADGE, P, [tuple(range(40))], False)
        t = np.linspace(0, 1, 12); lf = np.concatenate([np.stack([.004 + .014 * t, -.0215 - .008 * t - .0045 * np.sin(math.pi * t)], 1), np.stack([.004 + .014 * t, -.0215 - .008 * t + .0035 * np.sin(math.pi * t)], 1)[::-1][1:-1]])
        m.add(BADGE, np.stack([lf[:, 0], np.full(len(lf), y1 + .0002), lf[:, 1]], 1), [tuple(range(len(lf)))], False)
    elif name == 'elite':
        t = np.linspace(0, 2 * math.pi, 48, endpoint=False); P = np.stack([.0165 * np.cos(t), np.full(48, y1), .0165 * np.sin(t)], 1); m.add(BADGE, *B.sweep(P, (0, 1, 0), [(-.0009, 0), (-.0007, .0003), (.0007, .0003), (.0009, 0)], True)); text(m, 'EX', .0165, (0, y1 + .0001, 0), BADGE, True)
    else:
        text(m, 'TINKA', .0135, (.118, y1 + .0001, .092), BADGE, True); m.add(RED, *B.sweep(np.array([(.1385, y1 - .0002, .0860), (.1385, y1 + .0004, .0860)]), (0, 0, 1), B.circle(.0016, 10)))
    for i in range(n0, len(m.parts)): mt, V, F, sm = m.parts[i]; m.parts[i] = (mt, np.asarray(V) - off, F, sm)


if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name in SPECS:
        s = SPECS[name]; bpy.ops.wm.read_factory_settings(use_empty=True); col = bpy.context.scene.collection
        B.PAINT.update({BODY: s['body'], 'deck': s['deck'], DARK: (.012, .012, .013), KEY: s['key'], SCREEN: (.02, .03, .05), EDGE: tuple(min(1, c * 1.12 + .004) for c in s['deck']), RED: (.55, .012, .015), BADGE: (.10, .10, .11) if name == 'mango' else (.13, .13, .14) if name == 'elite' else (.42, .42, .43)})
        off = np.array([0, s['h'] - s['lid'], -s['d'] / 2 + .0035]); got = []
        m = B.Model(False); base(m, name); got.append(B.tris(B.emit(m, 'base', col)))
        m = B.Model(False); lid(m, name, off); o = B.emit(m, 'lid', col); o.location = (off[0], -off[2], off[1]); got.append(B.tris(o))
        c = B.Model(False); c.add('deck', *slab(s['w'], s['d'], .0012, s['h'] - s['lid'] - .0008, s['r'], (.004, .001), 3)); lid(c, name, 0 * off); c.parts = [p for p in c.parts if p[0] not in (SCREEN,)]; got.append(B.tris(B.emit(c, 'closed', col)))
        p = os.path.join(out, name + '.glb'); bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
        print(name, [s[k] for k in 'wdh'], 'triangles', got, os.path.getsize(p) // 1024, 'KB')
