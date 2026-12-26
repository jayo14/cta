"""Three school backpacks and a tote, from real dimensions. Run: luigi venv python build.py [out_dir]

Game axes while building: +X left, +Y up, +Z forward. A backpack's back panel is z = 0 and its top is y = 0, so it
extends towards -Z and -Y. The tote hangs from the middle of its open top at the origin, long side along Z.
Shoulder straps are not here: the game fits them to each body (apps/client/src/actors/Bags.ts).
Shapes follow common Nigerian laptop backpacks; the label is our own made-up "PONESU".
"""
import sys, os, math
import numpy as np, bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'out')
FABRIC, TRIM, METAL, STRIP, TAG, INSIDE, TEETH, LEATHER, PRINT, HIDE = 'fabric', 'trim', 'metal', 'strip', 'tag', 'inside', 'teeth', 'leather', 'print', 'hide'


class Model:
    def __init__(self, lite): self.lite, self.parts = lite, []
    def add(self, mat, V, F, smooth=True): self.parts.append((mat, np.asarray(V, float), F, smooth))


def rr(w, h, rt, rb, inset, nc, ns):
    """Rounded rectangle, top at y=0, drawn inwards by `inset`; always the same number of points."""
    hw = max(w / 2 - inset, 1e-4); top, bot = -inset, -h + inset
    if top - bot < 2e-4: top = bot = (top + bot) / 2; top += 1e-4; bot -= 1e-4
    lim = min(hw, (top - bot) / 2) * 0.999; rt, rb = min(max(rt - inset, 0.0005), lim), min(max(rb - inset, 0.0005), lim)
    cs = [(hw - rt, top - rt, rt, 0), (-hw + rt, top - rt, rt, 90), (-hw + rb, bot + rb, rb, 180), (hw - rb, bot + rb, rb, 270)]
    p = []
    for k, (cx, cy, r, a0) in enumerate(cs):
        arc = [(cx + r * math.cos(math.radians(a0 + 90 * i / nc)), cy + r * math.sin(math.radians(a0 + 90 * i / nc))) for i in range(nc + 1)]
        p += arc
        nx, ny, nr, na = cs[(k + 1) % 4]
        q = (nx + nr * math.cos(math.radians(na)), ny + nr * math.sin(math.radians(na)))
        p += [(arc[-1][0] + (q[0] - arc[-1][0]) * i / ns, arc[-1][1] + (q[1] - arc[-1][1]) * i / ns) for i in range(1, ns)]
    return np.array(p)


def loft(rings, cap_start=True, cap_end=True, closed=True):
    n = len(rings[0]); V = np.concatenate(rings); F = []
    for r in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n; a, b = r * n, (r + 1) * n
            F.append((a + i, a + j, b + j, b + i))
    if cap_start: F.append(tuple(range(n))[::-1])
    if cap_end: F.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return V, F


class Box:
    """A soft box: outline in the XY plane, depth along -Z, rounded front edge and a front that bulges."""
    def __init__(s, w, h, d, rt, rb, edge, puff, x=0, y=0, z=0, back=0.012, side=0.004, taper=0.0):
        s.__dict__.update(w=w, h=h, d=d, rt=rt, rb=rb, edge=edge, puff=puff, x=x, y=y, z=z, back=back, side=side, taper=taper)
    def bulge(s, X, Y):
        u = np.clip(1 - (2 * X / s.w) ** 2, 0, 1); v = np.clip(1 - ((2 * Y / s.h) + 1) ** 2, 0, 1)
        return s.puff * (u * v) ** 0.6 + s.taper * np.clip(-Y / s.h, 0, 1)
    def front(s, X, Y):
        """height of the front face (as z) at a point given in the bag's own XY"""
        return s.z - s.d - s.bulge(np.asarray(X, float) - s.x, np.asarray(Y, float) - s.y)
    def ring(s, inset, depth, nc, ns, lift=0.0, frac=1.0):
        p = rr(s.w, s.h, s.rt, s.rb, inset, nc, ns); X, Y = p[:, 0], p[:, 1]
        z = s.z - depth - lift - frac * s.bulge(X, Y)
        return np.stack([X + s.x, Y + s.y, z], 1)
    def mesh(s, lite):
        nc, ns = (2, 1) if lite else (7, 7); R = []
        for a in ([1] if lite else [0, 0.5, 1]): # rounded back edge
            R.append(s.ring(s.back * (1 - math.sin(a * math.pi / 2)), s.back * (1 - math.cos(a * math.pi / 2)) * 0.6, nc, ns, frac=0))
        if not lite:
            for t in (0.25, 0.5, 0.75): # sides swell a little
                R.append(s.ring(-s.side * math.sin(math.pi * t), s.back * 0.6 + (s.d - s.edge - s.back * 0.6) * t, nc, ns, frac=t * 0.8))
        for a in ([0, 1] if lite else np.linspace(0, 1, 6)):
            R.append(s.ring(s.edge * (1 - math.cos(a * math.pi / 2)), s.d - s.edge + s.edge * math.sin(a * math.pi / 2), nc, ns, frac=0.8 + 0.2 * a))
        m = min(s.w, s.h) / 2
        for k in ([] if lite else [0.3, 0.55, 0.8]): R.append(s.ring(s.edge + (m - s.edge) * k, s.d, nc, ns))
        R.append(s.ring(m * 0.995, s.d, nc, ns))
        return loft(R)


def frames(P, up, closed):
    P = np.asarray(P, float); T = (np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; up = np.broadcast_to(np.asarray(up, float), P.shape)
    B = np.cross(T, up); B /= np.linalg.norm(B, axis=1)[:, None] + 1e-9
    return P, T, B, np.cross(B, T)


def sweep(P, up, section, closed=False):
    """section: list of (across, out) in metres"""
    P, T, B, N = frames(P, up, closed); S = np.array(section)
    R = [P[i] + S[:, :1] * B[i] + S[:, 1:] * N[i] for i in range(len(P))]
    V, F = loft(R, not closed, not closed)
    if closed:
        n, m = len(S), len(P); F += [((m - 1) * n + i, (m - 1) * n + (i + 1) % n, (i + 1) % n, i) for i in range(n)]
    return V, F


def circle(r, n=6): return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def band(w, t): return [(-w / 2, 0), (-w / 2 * 0.86, t), (w / 2 * 0.86, t), (w / 2, 0)]
OUTWARD = (0, 0, -1)


def on(box, pts, lift=0.0):
    p = np.asarray(pts, float); return np.stack([p[:, 0], p[:, 1], box.front(p[:, 0], p[:, 1]) - lift], 1)


def line(a, b, n): return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]


def block(m, mat, c, size, rot=0.0):
    x, y, z = [v / 2 for v in size]; b = min(x, y, z) * 0.45; V = []
    for sz, k in ((z, b), (z - b, 0), (-z + b, 0), (-z, b)):
        for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)): V.append((sx * (x - k), sy * (y - k), sz))
    V = np.array(V); F = [(3, 2, 1, 0), (12, 13, 14, 15)]
    for r in range(3): F += [(r * 4 + i, r * 4 + (i + 1) % 4, r * 4 + 4 + (i + 1) % 4, r * 4 + 4 + i) for i in range(4)]
    c_, s_ = math.cos(rot), math.sin(rot); V = V @ np.array([[c_, s_, 0], [-s_, c_, 0], [0, 0, 1]])
    m.add(mat, V + np.array(c), F, False)


def zip_(m, box, pts, n=None, lift=0.0005, wide=0.017, puller=None, hang=(0.0, -1.0), length=0.034):
    """tape, two rows of teeth drawn as one raised bead, and a slider with a cord"""
    if m.lite: return
    P = on(box, pts, lift); m.add(TRIM, *sweep(P, OUTWARD, band(wide, 0.0012)))
    m.add(TEETH if n == 'metal' else INSIDE, *sweep(P - [0, 0, 0.0010], OUTWARD, band(0.0046, 0.0014)))
    if puller is not None:
        i = min(int(puller * (len(P) - 1)), len(P) - 1); pull(m, P[i], hang, length)


def pull(m, at, hang=(0, -1), length=0.034, w=0.007):
    if m.lite: return
    at = np.asarray(at) - [0, 0, 0.004]; h = np.array([*hang, 0.0]); h /= np.linalg.norm(h); ang = math.atan2(h[0], -h[1])
    block(m, METAL, at, (0.009, 0.013, 0.005), ang)
    block(m, METAL, at + h * (0.008 + length / 2), (w, length, 0.0028), ang)


def text(m, s, size, at, rot=0.0, depth=0.0007, mat=STRIP):
    if m.lite: return
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 3; c.space_character = 1.12
    font = os.environ.get('LABEL_FONT')
    if font: c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); bpy.context.view_layer.update()
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    V = np.array([v.co for v in me.vertices]); F = [tuple(p.vertices) for p in me.polygons]
    a = math.radians(rot); V = V @ np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]])
    V[:, 0] *= -1; V[:, 2] *= -1 # it is read from behind the wearer: right way round when looking along +Z
    m.add(mat, V + np.array(at), F, False); bpy.data.objects.remove(o)


def piping(m, box, inset, depth, r=0.0022, mat=TRIM, frac=1.0):
    if m.lite: return
    nc, ns = 7, 7; m.add(mat, *sweep(box.ring(inset, depth, nc, ns, frac=frac), OUTWARD, circle(r, 5), True))


def handle(m, z, span=0.10, rise=0.045, w=0.024, y=-0.006):
    n = 5 if m.lite else 14
    P = [(span / 2 * math.cos(math.pi * i / n), y + rise * math.sin(math.pi * i / n) ** 0.55, z) for i in range(n + 1)]
    m.add(TRIM, *sweep(P, (0, 0, 1), [(-0.0035, -w / 2), (0.0035, -w / 2), (0.0045, 0), (0.0035, w / 2), (-0.0035, w / 2), (-0.0045, 0)]))


def back_panel(m, w, h):
    """the side that touches the wearer: two foam pads and a mesh channel"""
    if m.lite: return
    for sx in (1, -1):
        b = Box(w * 0.36, h * 0.74, 0.007, 0.03, 0.03, 0.006, 0.003, x=sx * w * 0.22, y=-h * 0.14)
        V, F = b.mesh(False); V[:, 2] = -V[:, 2] - 0.004; m.add(TRIM, V, [f[::-1] for f in F])
    for sx in (1, -1): # where the padded straps are sewn in, and where their webbing ends
        block(m, TRIM, (sx * 0.052, -0.052, 0.002), (0.07, 0.03, 0.006))
        block(m, TRIM, (sx * (w / 2 - 0.012), -h + 0.052, -0.01), (0.03, 0.045, 0.008), sx * 0.5)


def side_pocket(m, box, sx, h=0.17, d=0.085):
    """a stretch pocket for a water bottle, low on the side"""
    n = 3 if m.lite else 10; k = 2 if m.lite else 6; R = []
    x0 = box.w / 2 - 0.004; zc = -box.d * 0.47; y0 = -box.h + 0.036
    for j in range(k + 1):
        t = j / k; out = 0.016 * math.sin(math.pi * min(0.15 + t * 0.75, 1)) + 0.002; row = []
        for i in range(n + 1):
            a = math.pi * i / n; row.append((sx * (x0 + out * math.sin(a) ** 0.7), y0 + h * t, zc - d / 2 * math.cos(a) * sx * -1))
        R.append(np.array(row))
    m.add(TRIM, *loft(R, False, False, False)); m.add(TRIM, *sweep(R[-1], (0, 1, 0), circle(0.003, 5)))


def slim(m):
    """PONESU Slim: the flat laptop bag with one upright zip beside a pale strip."""
    W, H, D = 0.300, 0.450, 0.125
    b = Box(W, H, D, 0.058, 0.034, 0.030, 0.010, taper=0.006); m.add(FABRIC, *b.mesh(m.lite)); handle(m, -0.030); back_panel(m, W, H)
    for z in ([] if m.lite else [0.040, 0.066]): # two compartments, zipped over the top and down the sides
        P = b.ring(-0.0042, z, 7, 7, frac=0.4); n = len(P); q = np.concatenate([P[-9:], P[:26]]); up = q - [0, -0.2, 0]; up[:, 2] = 0
        m.add(TRIM, *sweep(q, up, band(0.013, 0.0012))); m.add(INSIDE, *sweep(q * [1.004, 1, 1], up, band(0.004, 0.0024)))
        pull(m, q[6] + [0.004, 0, 0.004], (0, -1), 0.03)
    piping(m, b, 0.006, D - 0.018)
    zip_(m, b, line((-0.092, -0.085), (-0.092, -0.255), 16), puller=0.03)
    if m.lite: m.add(STRIP, *sweep(on(b, line((-0.076, -0.08), (-0.076, -0.255), 3), 0.001), OUTWARD, band(0.013, 0.001)))
    else: m.add(STRIP, *sweep(on(b, line((-0.0765, -0.080), (-0.0765, -0.258), 16), 0.0004), OUTWARD, band(0.0125, 0.0016)))
    text(m, 'PONESU', 0.021, (0.112, -0.375, float(b.front(0.112, -0.375)) - 0.0004), 90)
    if not m.lite: # cable port, low on the side
        block(m, INSIDE, (-W / 2 - 0.004, -0.335, -0.050), (0.006, 0.030, 0.016)); block(m, METAL, (-W / 2 - 0.0065, -0.335, -0.050), (0.004, 0.013, 0.007))
    side_pocket(m, b, 1); return W, H, D


def campus(m):
    """PONESU Campus: round-shouldered, three compartments, arched pocket and a big lower pocket."""
    W, H, D = 0.320, 0.470, 0.120
    b = Box(W, H, D, 0.125, 0.045, 0.036, 0.012, taper=0.010); m.add(FABRIC, *b.mesh(m.lite)); handle(m, -0.028, 0.11, 0.05); back_panel(m, W, H)
    f = Box(0.272, 0.395, 0.046, 0.105, 0.045, 0.026, 0.012, y=-0.060, z=float(b.front(0, -0.2)) + 0.026); m.add(FABRIC, *f.mesh(m.lite))
    p = Box(0.236, 0.175, 0.034, 0.055, 0.040, 0.020, 0.010, y=-0.270, z=float(f.front(0, -0.35)) + 0.016); m.add(FABRIC, *p.mesh(m.lite))
    piping(m, b, 0.008, D - 0.020); piping(m, f, 0.005, 0.030); piping(m, p, 0.004, 0.022)
    zip_(m, f, line((0.082, -0.152), (-0.082, -0.152), 18), 'metal', puller=0.04, hang=(0.1, -1), length=0.036)
    if not m.lite:
        for bx, dep, sx in ((b, 0.045, 1), (b, 0.045, -1), (f, 0.010, 1)):
            r = bx.ring(-0.004, dep, 7, 7, frac=0.3); n = len(r); q = np.concatenate([r[-10:], r[:27]]); up = q - [0, bx.y - 0.2, 0]; up[:, 2] = 0
            if sx > 0: m.add(TRIM, *sweep(q, up, band(0.014, 0.0014))); m.add(TEETH, *sweep(q, up, band(0.004, 0.0026)))
            pull(m, (q[4] if sx > 0 else q[-5]) + [0, 0, 0.004], (0, -1), 0.036)
        zq = p.ring(0.001, 0.013, 7, 7, frac=0.2); q = np.concatenate([zq[-6:], zq[:22]]); up = q - [0, p.y - 0.09, 0]; up[:, 2] = 0
        m.add(TRIM, *sweep(q, up, band(0.012, 0.0014))); m.add(TEETH, *sweep(q, up, band(0.004, 0.0024))); pull(m, q[3] + [0, 0, 0.004], (0, -1), 0.034)
        z = float(f.front(0, -0.205)); block(m, METAL, (0, -0.205, z - 0.001), (0.052, 0.017, 0.004)); text(m, 'PONESU', 0.0115, (0, -0.205, z - 0.0034), 0, 0.0004, INSIDE)
        for k in (-1, 1): m.add(TRIM, *sweep(on(p, [(k * (0.088 - 0.03 * math.sin(t * math.pi / 2)), -0.300 - 0.13 * t) for t in np.linspace(0, 1, 9)], 0), OUTWARD, circle(0.0011, 4)))
    side_pocket(m, b, 1, 0.18); side_pocket(m, b, -1, 0.18); return W, H, D


def cargo(m):
    """PONESU Cargo: squarer and glossier, a smooth panel above, a box pocket with a flap below."""
    W, H, D = 0.310, 0.460, 0.130
    b = Box(W, H, D, 0.070, 0.040, 0.030, 0.008, taper=0.004); m.add(FABRIC, *b.mesh(m.lite)); handle(m, -0.030, 0.12, 0.05, 0.028); back_panel(m, W, H)
    u = Box(0.262, 0.168, 0.026, 0.050, 0.014, 0.014, 0.008, y=-0.035, z=float(b.front(0, -0.1)) + 0.010); m.add(FABRIC, *u.mesh(m.lite))
    l = Box(0.270, 0.225, 0.052, 0.022, 0.034, 0.018, 0.008, y=-0.222, z=float(b.front(0, -0.33)) + 0.010); m.add(FABRIC, *l.mesh(m.lite))
    k = Box(0.150, 0.105, 0.012, 0.010, 0.026, 0.007, 0.003, y=-0.250, z=float(l.front(0, -0.3)) + 0.004); m.add(FABRIC, *k.mesh(m.lite))
    piping(m, b, 0.007, D - 0.019); piping(m, u, 0.003, 0.018, 0.0018); piping(m, l, 0.004, 0.042); piping(m, k, 0.002, 0.009, 0.0014)
    block(m, TAG, (0.052, -0.262, float(k.front(0.052, -0.262)) - 0.0005), (0.038, 0.022, 0.0022))
    if not m.lite:
        m.add(TRIM, *sweep(on(u, line((0.123, -0.112), (-0.123, -0.112), 14)), OUTWARD, circle(0.0014, 4))) # seam across the smooth panel
        for bx, dep in ((b, 0.048), (l, 0.018)):
            r = bx.ring(-0.003, dep, 7, 7, frac=0.3); q = np.concatenate([r[-8:], r[:25]]); up = q - [0, bx.y - 0.18, 0]; up[:, 2] = 0
            m.add(TRIM, *sweep(q, up, band(0.014, 0.0014))); m.add(TEETH, *sweep(q, up, band(0.004, 0.0026))); pull(m, q[3] + [0, 0, 0.004], (0, -1), 0.036); pull(m, q[-4] + [0, 0, 0.004], (0, -1), 0.036)
        z = float(l.front(-0.072, -0.405)); block(m, METAL, (-0.078, -0.408, z - 0.001), (0.066, 0.020, 0.003)); text(m, 'PONESU', 0.0125, (-0.078, -0.408, z - 0.0028), 0, 0.0004, INSIDE)
    side_pocket(m, b, 1, 0.16); side_pocket(m, b, -1, 0.16); return W, H, D


def leather(m):
    """The hand-sewn one: printed body, leather base, a flap with two clip straps and flap pockets at the sides."""
    W, H, D = 0.295, 0.420, 0.145
    b = Box(W, H, D, 0.050, 0.030, 0.026, 0.012, taper=0.008); m.add(PRINT, *b.mesh(m.lite)); handle(m, -0.026, 0.09, 0.052, 0.026); back_panel(m, W, H)
    s = Box(W + 0.007, 0.078, D + 0.004, 0.004, 0.032, 0.026, 0.0, y=-H + 0.0745, z=0.0015, taper=0.0); s.bulge = lambda X, Y: b.bulge(X, np.asarray(Y) + s.y) + 0.0005
    m.add(LEATHER, *s.mesh(m.lite))
    # flap: a thick sheet from the back edge, over the top and down the front, its lower corners rounded
    path = [(0.004, -0.030), (0.006, -0.008), (0.002, 0.005), (-0.030, 0.010), (-0.080, 0.010), (-D * 0.86, 0.004), (-D - 0.007, -0.014)]
    k = 7 if m.lite else 20; path += [(float(b.front(0, y)) - 0.006, y) for y in np.linspace(-0.035, -0.182, k)]
    if not m.lite: # round the bends
        for _ in range(2): path = [path[0]] + [q for a, c in zip(path, path[1:]) for q in ((a[0] * .75 + c[0] * .25, a[1] * .75 + c[1] * .25), (a[0] * .25 + c[0] * .75, a[1] * .25 + c[1] * .75))] + [path[-1]]
    path = np.array(path); n = 4 if m.lite else 18; R = []; end = path[-1][1]
    for i, (z, y) in enumerate(path):
        up = max(0.0, 0.035 - (y - end)) if z < -D * 0.9 else 0.0; hw = W * 0.455 - (0.035 - math.sqrt(max(0.035 ** 2 - up ** 2, 1e-8)))
        t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; t = t / (np.linalg.norm(t) + 1e-9); nz, ny = -abs(t[1]) if z < -0.02 else abs(t[1]), abs(t[0])
        x = np.linspace(hw, -hw, n + 1); sag = 0.0045 * (2 * x / W) ** 2 * (1 if z < -D * 0.9 else 0.4)
        sag = np.asarray(sag); o = np.zeros_like(x); out = np.stack([x, o + y + ny * 0.0035 - (0 if ny < .3 else sag), z + nz * 0.0035 + (sag if nz < -.5 else o)], 1); inn = np.stack([x, o + y - ny * 0.001 - (0 if ny < .3 else sag), z - nz * 0.001 + (sag if nz < -.5 else o)], 1)
        R.append(np.concatenate([out, inn[::-1]]))
    m.add(LEATHER, *loft(R))
    front = lambda x, y: float(b.front(x, y)) - (0.0105 if y > -0.178 else 0.0025)
    for sx in (1, -1):
        x = sx * 0.072; ys = np.linspace(-0.045, -0.352, 5 if m.lite else 40); zs = np.array([front(x, y) for y in ys])
        if not m.lite: zs = np.convolve(np.pad(zs, 2, 'edge'), np.ones(5) / 5, 'valid')
        m.add(TRIM, *sweep(np.stack([np.full_like(ys, x), ys, zs], 1), OUTWARD, band(0.024, 0.0028)))
        if m.lite: continue
        for y, h in ((-0.196, 0.040), (-0.330, 0.018)):
            z = front(x, y) - 0.004; block(m, METAL, (x, y, z), (0.031, h, 0.007)); block(m, INSIDE, (x, y, z - 0.0032), (0.017, h * 0.45, 0.0022))
        q = Box(0.098, 0.150, 0.034, 0.012, 0.022, 0.014, 0.006); f = Box(0.106, 0.064, 0.008, 0.012, 0.022, 0.005, 0.004, y=0.006, z=-0.0325)
        for box, mat in ((q, PRINT), (f, LEATHER)): # side pockets, built flat and turned to face outwards
            V, F = box.mesh(False); V = np.stack([-sx * V[:, 2] + sx * (W / 2 - 0.003), V[:, 1] - 0.215, sx * V[:, 0] - D * 0.48], 1); m.add(mat, V, F)
        block(m, METAL, (sx * (W / 2 + 0.043), -0.262, -D * 0.48), (0.004, 0.010, 0.010))
    if not m.lite:
        m.add(LEATHER, *sweep(on(b, [(0.010 * math.sin(t * 7), -0.186 - 0.10 * t) for t in np.linspace(0, 1, 14)], 0.003), OUTWARD, circle(0.0022, 5))) # drawcord
        m.add(LEATHER, *sweep(on(b, [(0.012 + 0.012 * math.sin(t * 5), -0.186 - 0.085 * t) for t in np.linspace(0, 1, 14)], 0.003), OUTWARD, circle(0.0022, 5)))
        text(m, 'IKO', 0.014, (0, -0.120, front(0, -0.12) - 0.0012), 0, 0.0005, TEETH); text(m, 'HANDMADE', 0.0058, (0, -0.135, front(0, -0.135) - 0.0012), 0, 0.0004, TEETH)
    return W, H, D


def tote(m):
    """A structured shoulder tote: 36 cm at the base, 38 at the mouth, folded gussets, stitched handle tabs."""
    H = 0.280; nc, ns = (2, 1) if m.lite else (5, 10); ks = [0, 0.55, 1] if m.lite else [0, 0.012, 0.03, 0.05, 0.12, 0.3, 0.5, 0.7, 0.86, 0.95, 1]
    def ring(t, shrink=0.0): # t: 0 at the base, 1 at the mouth
        L = 0.335 + 0.045 * t - shrink * 2; T = (0.105 - 0.058 * t ** 1.3) - shrink * 2
        if t < 0.05: L -= 0.014 * (1 - t / 0.05) ** 2; T -= 0.014 * (1 - t / 0.05) ** 2
        p = rr(L, T, 0.022 * (1 - 0.35 * t), 0.022 * (1 - 0.35 * t), 0, nc, ns); X = p[:, 0]; Y = p[:, 1] + T / 2 # X along the length, Y through the thickness
        g = 0.013 * math.sin(math.pi * min(t, 1)) ** 1 * t; ends = np.abs(X) > L / 2 - 0.03
        X = np.where(ends, X * (1 - g * 1.6 * np.clip(1 - np.abs(Y) / (T / 2), 0, 1) / (L / 2)), X) # the ends fold in
        sag = -0.010 * np.cos(np.clip(X / (L / 2), -1, 1) * math.pi / 2) * t ** 3 # the mouth dips between the handles
        full = 0.006 * math.sin(math.pi * min(t * 1.1, 1)) * np.cos(np.clip(X / (L / 2), -1, 1) * math.pi / 2)
        return np.stack([Y + np.sign(Y) * full, np.full_like(X, -H + H * t) + sag, X], 1)
    R = [ring(t) for t in ks]; m.add(HIDE, *loft(R, True, False))
    inner = [ring(1, 0.0025), ring(0.88, 0.009)] if m.lite else [ring(1, 0.0025), ring(0.75, 0.003), ring(0.7, 0.012)]; V, F = loft([R[-1]] + inner, False, True); m.add(INSIDE, V, F)
    if m.lite: return 0.38, H, 0.05
    m.add(LEATHER, *sweep(ring(0.985) + 0, (0, 0.0001, 0) - (0 * ring(0.985)) + ring(0.985) * [8, 0, 1], band(0.012, 0.0012), True)) # bound mouth
    for sx in (1, -1):
        for z in (-0.095, 0.095): # stitched tabs that hold the handles
            x = sx * (0.047 / 2 + 0.006); V, F = [], []
            block(m, LEATHER, (0, 0, 0), (0.028, 0.062, 0.0035)); mat, V, F, s = m.parts.pop(); V = V[:, [2, 1, 0]] * [1, 1, 1]; m.add(LEATHER, V * [1, 1, 1] + [x + sx * 0.0015, -0.036, z], [f[::-1] for f in F], False)
            block(m, METAL, (x + sx * 0.0048, -0.052, z), (0.003, 0.006, 0.006))
    return 0.38, H, 0.05


# colour of each part; `fabric` is white here and dyed in the game
PAINT = {FABRIC: (1, 1, 1), TRIM: (0.045, 0.045, 0.05), METAL: (0.42, 0.42, 0.44), STRIP: (0.52, 0.54, 0.56), TAG: (0.62, 0.17, 0.03), TEETH: (0.13, 0.13, 0.135), LEATHER: (0.030, 0.026, 0.024), PRINT: (1, 1, 1), HIDE: (1, 1, 1), INSIDE: (0.012, 0.012, 0.014)}


def emit(m, name, col):
    """to one Blender object: vertex colour = part colour x how open the spot is; alpha 1 on cloth that takes the dye"""
    V, F, S, mats, off = [], [], [], [], 0
    for mat, v, f, s in m.parts: V.append(v); F += [tuple(i + off for i in q) for q in f]; S += [s] * len(f); mats += [mat] * len(f); off += len(v)
    V = np.concatenate(V); B = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)
    me = bpy.data.meshes.new(name); me.from_pydata(B.tolist(), [], F); names = sorted(set(mats))
    for n in names:
        k = bpy.data.materials.get(n) or bpy.data.materials.new(n); me.materials.append(k)
    for p, s, mt in zip(me.polygons, S, mats): p.use_smooth = s; p.material_index = names.index(mt)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); start = 0
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(me); bm.free()
    # each closed part faces outwards; open ones (pockets, rims) are drawn from both sides in the game
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    tree = BVHTree.FromPolygons([tuple(v.co) for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    rng = np.random.default_rng(3); D = rng.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
    ao = []
    for v in me.vertices:
        n = v.normal; hit = c = 0
        for d in D:
            d = Vector(d);
            if d.dot(n) < 0: d = -d
            q = tree.ray_cast(v.co + n * 0.0015 + d * 0.0005, d, 0.05); c += 1
            if q[0] is not None: hit += 1 - q[3] / 0.05
        ao.append(1 - 0.75 * hit / c)
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        mt = names[p.material_index]; c = PAINT[mt]; a = 1.0 if mt in (FABRIC, PRINT, HIDE) else 0.0; ax = max(range(3), key=lambda k: abs(p.normal[k]))
        for li, vi in zip(p.loop_indices, p.vertices):
            k = ao[vi]; at.data[li].color = (c[0] * k, c[1] * k, c[2] * k, a); q = me.vertices[vi].co
            uv.data[li].uv = [(q[1], q[2]), (q[0], q[2]), (q[0], q[1])][ax]
    return o


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for make in [globals()[n] for n in (sys.argv[2].split(',') if len(sys.argv) > 2 else ['slim', 'campus', 'cargo', 'leather', 'tote'])]:
        bpy.ops.wm.read_factory_settings(use_empty=True); col = bpy.context.scene.collection
        size = None; got = []
        for lite in (False, True):
            m = Model(lite); size = make(m); o = emit(m, 'lite' if lite else 'full', col); got.append(tris(o))
        o0 = bpy.data.objects['full']; o0['size'] = list(size); path = os.path.join(OUT, make.__name__ + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_extras=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_apply=False)
        print(make.__name__, 'size', size, 'triangles', got, os.path.getsize(path) // 1024, 'KB')
