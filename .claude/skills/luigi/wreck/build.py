"""The burnt-out shell every exploded vehicle turns into.   luigi.sh setup, then:  ~/.cache/luigi/venv/bin/python build.py OUT_DIR [look]

One generic wreck, on purpose no particular make or type: the game stretches it to the size of whatever blew up.
Everything is laid out in the game's own axes (x left, y up, z forward, the ground at y 0) and bent by one common field,
so parts that touch stay together. The look is after photographs of burnt cars: bright rust next to white ash, black soot
round the openings, no glass, holes where the lamps were, bare rims without tyres, seat springs, a bare steering ring.
"""
import sys, os, math
import numpy as np, bpy
from mathutils import Matrix, Euler, Vector

OUT = os.path.abspath(sys.argv[1]); LOOK = 'look' in sys.argv; os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(11)
V3 = lambda *a: np.array(a, float)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))

# ---------------------------------------------------------------- one field that bends everything
def waves(n, lo, hi, seed):
    r = np.random.default_rng(seed); d = r.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    return d * (2 * math.pi / r.uniform(lo, hi, n))[:, None], r.uniform(0, 6.28, n)
W1, W2 = [waves(9, .9, 2.2, s) for s in (1, 2, 3)], [waves(14, .22, .55, s) for s in (4, 5, 6)]
def field(P, W, n): return np.stack([np.sin(P @ k.T + f).sum(1) / math.sqrt(n) for k, f in W], 1)
def crease(P, W, n): return np.stack([(1 - np.abs(np.sin(P @ k.T + f))).mean(1) - .36 for k, f in W], 1)
HITS = [ # where, reach, push
    (V3(.5, .6, 2.1), .55, V3(-.03, .02, -.2)), (V3(-.86, .6, 1.2), .5, V3(.12, 0, 0)), (V3(.88, .62, -.6), .55, V3(.1, .02, 0)),
    (V3(-.6, .75, -2.1), .5, V3(.05, -.04, .16)), (V3(-.62, 1.2, -.4), .6, V3(.05, -.12, 0)), (V3(.6, 1.24, .35), .45, V3(.02, .05, -.04))]
def bend(P, much=1.0):
    P = np.asarray(P, float); q = P + much * (.03 * field(P, W1, 9) + .085 * crease(P, W2, 14) * V3(1, .8, .8))
    for at, r, push in HITS: q = q + much * np.exp(-(((P - at) ** 2).sum(1) / r ** 2) * 2)[:, None] * push
    q[:, 1] = np.maximum(q[:, 1], .012 * much + np.minimum(P[:, 1], .012)); return q

# ---------------------------------------------------------------- parts
parts = []  # verts, faces, inner (0 outside, 1 inside)
SUNK = np.array(Matrix.Translation((0, -.1, 0)) @ Euler((math.radians(1.1), 0, math.radians(1.6))).to_matrix().to_4x4()); down = [True]
def put(P, F, inner=0., much=1., M=None, sharp=False):
    P = bend(P, much) if much else np.asarray(P, float)
    if M is not None: P = (np.asarray(M)[:3, :3] @ P.T).T + np.asarray(M)[:3, 3]
    if down[0]: P = (SUNK[:3, :3] @ P.T).T + SUNK[:3, 3]
    P = np.array(P); P[:, 1] = np.maximum(P[:, 1], .004); parts.append((P, F, inner, sharp))
def sheet(fn, nu, nv, keep=lambda s, t: True, inner=0., much=1., lip=.022, M=None):
    """A piece of sheet metal; `lip` folds its free edges in, so it does not look like paper."""
    P = np.array([fn(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)], float); at = lambda i, j: i * (nv + 1) + j
    F = [(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) for i in range(nu) for j in range(nv) if keep((i + .5) / nu, (j + .5) / nv)]
    if lip:
        E = {}
        for f in F:
            for a, b in zip(f, f[1:] + f[:1]): E[(a, b)] = E.get((a, b), 0) + 1
        rim = [e for e in E if (e[1], e[0]) not in E]; N = np.zeros_like(P)
        for f in F:
            n = np.cross(P[f[2]] - P[f[0]], P[f[3]] - P[f[1]]); n /= np.linalg.norm(n) + 1e-9
            for i in f: N[i] += n
        N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9; new = {}; Q = list(P)
        for a, b in rim:
            for i in (a, b):
                if i not in new: new[i] = len(Q); Q.append(P[i] - N[i] * lip)
        P = np.array(Q); F = F + [(b, a, new[a], new[b]) for a, b in rim]
    used = sorted({i for f in F for i in f}); to = {i: k for k, i in enumerate(used)}
    put(P[used], [tuple(to[i] for i in f) for f in F], inner, much, M)
def tube(path, r, sides=6, flat=1., inner=0., much=1., closed=False, caps=True, M=None, up=V3(0, 1, 0)):
    P = np.array(path, float); n = len(P); T = np.gradient(P, axis=0) if not closed else np.roll(P, -1, 0) - np.roll(P, 1, 0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; Q, F = [], []
    for p, t in zip(P, T):
        a = np.cross(t, up if abs(t @ up) < .95 else V3(1, 0, 0)); a /= np.linalg.norm(a); b = np.cross(t, a)
        Q += [p + a * r * math.cos(k) + b * r * flat * math.sin(k) for k in (np.arange(sides) + .5) * 2 * math.pi / sides]
    for i in range(n if closed else n - 1):
        for k in range(sides): j = (i + 1) % n; F.append((i * sides + k, i * sides + (k + 1) % sides, j * sides + (k + 1) % sides, j * sides + k))
    if caps and not closed: F += [tuple(range(sides))[::-1], tuple(range((n - 1) * sides, n * sides))]
    put(Q, F, inner, much, M, sides <= 5)
def line(a, b, n): return [V3(*a) + (V3(*b) - V3(*a)) * i / n for i in range(n + 1)]
def path(pts, n):
    P = [V3(*p) for p in pts]; L = np.cumsum([0] + [np.linalg.norm(b - a) for a, b in zip(P, P[1:])]); return [np.array([np.interp(s, L, [p[k] for p in P]) for k in range(3)]) for s in np.linspace(0, L[-1], n + 1)]
def turned(prof, sides, M, inner=.8, keep=lambda k, i: True, much=0.):
    """A profile [(radius, along x)] spun round the x axis."""
    Q = [V3(x, r * math.cos(a), r * math.sin(a)) for a in np.arange(sides) * 2 * math.pi / sides for r, x in prof]; m = len(prof)
    put(Q, [(k * m + i, ((k + 1) % sides) * m + i, ((k + 1) % sides) * m + i + 1, k * m + i + 1) for k in range(sides) for i in range(m - 1) if keep(k, i)], inner, much, M)
def box(at, size, inner=1., much=.5, M=None, n=2):
    c, h = V3(*at), V3(*size) / 2
    for ax in range(3):
        for s in (-1, 1):
            u, v = [(1, 2), (2, 0), (0, 1)][ax]
            def f(a, b, ax=ax, s=s, u=u, v=v):
                p = c.copy(); p[ax] += s * h[ax] * (1 - .06 * ((2 * a - 1) ** 4 + (2 * b - 1) ** 4)); p[u] += (2 * a - 1) * h[u] * s; p[v] += (2 * b - 1) * h[v]; return p
            sheet(f, n, n, inner=inner, much=much, lip=0, M=M)
def at(x, y, z, rx=0, ry=0, rz=0): return np.array(Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4())

half = lambda z: .87 - .05 * sm(1.2, 2.1, z) - .035 * sm(1.4, 2.1, -np.asarray(z))
def side(z, y, s): return s * half(z) * (1 - .3 * max(0., y - .62) ** 2 - .55 * max(0., .46 - y) ** 2)
ARCH = .365
def arched(z, y, cz):
    """Nothing hangs into a wheel opening: points in it are pushed out to its edge."""
    dz, dy = z - cz, y - .24; d = math.hypot(dz, dy)
    return (z, y) if d >= ARCH else (cz + dz / max(d, 1e-6) * ARCH, .24 + dy / max(d, 1e-6) * ARCH)

for s in (1, -1):
    # front wing, folded over under the bonnet, running round the corner of the nose
    def wing(a, b, s=s):
        z = 1.0 + 1.09 * a; top = .87 - .09 * sm(0, 1, a); y = .3 + (top - .3) * min(1, b / .88); z, y = arched(z, y, 1.42); x = side(z, y, s) - s * .2 * sm(1.86, 2.1, z) ** 2
        return V3(x - s * .07 * max(0, (b - .88) / .12), y, z)
    sheet(wing, 16, 9, lambda a, b: math.hypot(1.0 + 1.09 * a - 1.42, .3 + .55 * b / .88 - .24) > ARCH - .03)
    # rear quarter
    def quarter(a, b, s=s):
        z = -1.02 - 1.08 * a; y = .3 + (.9 - .3) * min(1, b / .9); z, y = arched(z, y, -1.4); x = side(z, y, s) - s * .16 * sm(1.9, 2.12, -z) ** 2
        return V3(x - s * .09 * max(0, (b - .9) / .1), y, z)
    sheet(quarter, 16, 9, lambda a, b: math.hypot(-1.02 - 1.08 * a + 1.4, .3 + .6 * b / .9 - .24) > ARCH - .03)
    tube(line((s * .77, .25, 1.03), (s * .77, .25, -1.05), 10), .085, 6, .8)                                     # sill
    tube(path([(s * .76, .84, 1.02), (s * .69, 1.05, .7), (s * .6, 1.25, .36), (s * .605, 1.26, -.3), (s * .62, 1.2, -1.05), (s * .74, .9, -1.72)], 20), .036, 5, .8)  # A pillar, rail, rear pillar
    tube(path([(s * .79, .3, -.2), (s * .785, .84, -.2), (s * .61, 1.25, -.25)], 8), .042, 5, .6)                      # B pillar
    tube(path([(s * .77, .86, -1.05), (s * .62, 1.21, -.95)], 4), .034, 5, .7)                                     # the one behind the rear door
    # wheel housings and the tops of the springs
    for cz, w in ((1.42, .3), (-1.4, .26)):
        sheet(lambda a, b, s=s, cz=cz, w=w: V3(s * (.77 - w * b), .24 + ARCH * math.sin(math.pi * (.03 + .94 * a)) * (1 + .12 * b), cz - ARCH * math.cos(math.pi * (.03 + .94 * a))), 12, 2, inner=.9, lip=0)
        sheet(lambda a, b, s=s, cz=cz, w=w: V3(s * (.77 - w), .2 + (.04 + ARCH * 1.1 * math.sin(math.pi * a)) * b, cz - ARCH * math.cos(math.pi * a)), 10, 1, inner=.95, lip=0)
    turned([(.15, 0), (.12, .16), (.07, .2), (0, .2)], 10, at(s * .55, .62, 1.42, 0, 0, math.pi / 2), .75)

# doors: one hanging open, one gone, two buckled in their frames. Each is a skin, an inside with holes, and a bent window frame.
def door(s, z0, z1, M, bulge, frame, gash):
    def skin(a, b): z = z0 + (z1 - z0) * a; y = .29 + .57 * b; x = side(z, y, s) + s * (bulge * math.sin(math.pi * a) * math.sin(math.pi * min(1, b * 1.1)) - .055 * math.exp(-((b - .62 + .5 * (a - .5)) / .1) ** 2) * sm(0, .3, a) + .012 * sm(.4, .46, b)); return V3(x, y, z)
    sheet(skin, 11, 7, lambda a, b: not gash(a, b), M=M)
    sheet(lambda a, b: skin(a, b) - V3(s * .075, 0, 0), 9, 6, lambda a, b: not (.14 < a < .86 and (.12 < b < .42 or .55 < b < .84) and abs(a - .5) > .06), inner=.85, lip=0, M=M)
    if frame: tube(path([(side(z0, .86, s) - s * .03, .86, z0), (s * frame[0], frame[1], z0 + (z1 - z0) * frame[2]), (s * frame[0], frame[1] - .02, z0 + (z1 - z0) * .93), (side(z1, .86, s) - s * .03, .86, z1)], 12), .018, 4, M=M)
hinge = lambda s, z, deg, roll=0: np.array(Matrix.Translation((s * .8, .3, z)) @ Euler((0, math.radians(-s * deg), math.radians(roll))).to_matrix().to_4x4() @ Matrix.Translation((-s * .8, -.3, -z)))
door(1, .98, -.17, hinge(1, .98, 62, -5), .03, (.63, 1.17, .55), lambda a, b: a > .86 and .62 < b < .8)
door(1, -.23, -1.0, np.eye(4), .1, (.64, 1.18, .12), lambda a, b: a > .8 and b > .75)
door(-1, -.23, -1.0, hinge(-1, -.23, 17, 3), .05, None, lambda a, b: (a - .55) ** 2 + (b - .6) ** 2 * .5 < .025)

# bonnet: thrown up, folded across the middle and come down askew
sheet(lambda a, b: V3((2 * a - 1) * (.73 - .05 * b), .885 - .08 * b ** 2 + .19 * math.exp(-((b - .42 + .12 * (2 * a - 1)) / .17) ** 2) + .05 * (2 * a - 1) * b + .06 * b, .97 + 1.06 * b), 16, 14)
sheet(lambda a, b: V3((2 * a - 1) * .6, .85 - .08 * b ** 2 + .15 * math.exp(-((b - .42 + .12 * (2 * a - 1)) / .2) ** 2) + .05 * b, 1.02 + .92 * b), 10, 8, lambda a, b: a < .1 or a > .9 or b < .13 or b > .87 or abs(a - .5) < .06, inner=.9, lip=0)
# roof: fallen in, torn open at the back
sheet(lambda a, b: V3((2 * a - 1) * .605, 1.262 + .035 * (1 - (2 * a - 1) ** 2) - .2 * (math.sin(math.pi * a) * math.sin(math.pi * min(1, b * .92))) ** .8 + .05 * sm(.86, 1, b), .36 - 1.42 * b), 16, 16,
      lambda a, b: not (b > .62 and abs(a - .3 - .25 * (b - .62)) < .3 * (b - .62) + .02))
tube(line((-.6, 1.25, .36), (.6, 1.25, .36), 8), .03, 5, .7); tube(line((-.62, 1.2, -1.05), (.62, 1.2, -1.05), 8), .03, 5, .7)
# nose: a panel with holes for lamps and grille, the bar of the bumper hanging from it, the radiator behind
def nose(a, b): x = (2 * a - 1) * .69; return V3(x, .33 + .46 * b, 2.085 - .1 * (abs(x) / .69) ** 3)
sheet(nose, 20, 9, lambda a, b: not ((.27 < abs(a - .5) < .46 and .42 < b < .8) or (abs(a - .5) < .21 and (.35 < b < .82)) or (abs(a - .5) < .3 and b < .22)))
tube(path([(-.78, .36, 1.9), (-.6, .4, 2.1), (.1, .42, 2.17), (.62, .3, 2.12), (.8, .13, 1.95)], 12), .05, 4, .8)
sheet(lambda a, b: V3((2 * a - 1) * .36, .3 + .42 * b, 1.93 + .05 * math.sin(a * 5 + b * 3)), 8, 6, inner=.8)
# tail: the hatch is gone; a sill with holes for the lamps
def tail(a, b): x = (2 * a - 1) * .74; lift = .33 + (.3 + .24 * sm(.62, .8, abs(2 * a - 1))) * b; return V3(x, lift, -2.1 + .1 * (abs(x) / .74) ** 3)
sheet(tail, 20, 7, lambda a, b: not (.34 < abs(a - .5) < .46 and .42 < b < .86))
tube(path([(.8, .4, -1.95), (.6, .36, -2.14), (-.2, .3, -2.2), (-.7, .4, -2.12)], 10), .045, 4, .8)

# floor with its tunnel, the bulkhead, and the parcel shelf's cross bar
sheet(lambda a, b: V3((2 * a - 1) * .77, .2 + .13 * math.exp(-(((2 * a - 1) * .77) / .13) ** 2) * sm(-.5, -.2, 1 - 3.1 * b) + .17 * sm(1.7, 2.2, 3.1 * b) + .02 * math.sin(b * 60) * (abs(2 * a - 1) > .25) + .12 * math.exp(-((3.1 * b - 1.9) ** 2 + (2 * a - 1.3) ** 2) / .06), 1.02 - 3.1 * b), 14, 26, lambda a, b: not (.5 < b < .6 and .62 < a < .78), inner=1., lip=0)
sheet(lambda a, b: V3((2 * a - 1) * .75, .2 + .67 * b, 1.0 + .05 * math.sin(a * 9) * b), 12, 6, lambda a, b: not ((a - .7) ** 2 + (b - .55) ** 2 < .012), inner=.95, lip=0)
tube(line((-.75, .78, .84), (.75, .8, .84), 8), .032, 6, inner=1.); [tube(line((x, .22, .92), (x + .03, .78, .84), 4), .018, 4, inner=1.) for x in (-.12, .14)]
# steering column and ring
C, tilt = V3(.36, .8, .52), math.radians(-28); ring = [C + V3(.185 * math.cos(a), .185 * math.sin(a) * math.cos(tilt), .185 * math.sin(a) * math.sin(tilt)) for a in np.arange(20) * 2 * math.pi / 20]
tube(ring, .011, 5, inner=.7, closed=True, much=.6); tube([C + V3(0, -.05, .06), C + V3(0, -.12, .3), C + V3(.02, -.32, .45)], .025, 5, inner=.9, much=.6)
for a in (.3, 2.8, 4.7): tube([C + V3(.18 * math.cos(a), .18 * math.sin(a) * math.cos(tilt), .18 * math.sin(a) * math.sin(tilt)), C + V3(0, -.03, .04)], .009, 4, inner=.8, much=.6, caps=False)

# seats: bent tubes and springs, nothing else is left
def seat(x, z, w, lean, twist, rows=6):
    M = at(x, .25, z, 0, twist, 0); b = lambda t, side: V3(side * w / 2 * (1 - .12 * t ** 2), .16 + .62 * t * math.cos(lean), -.24 - .62 * t * math.sin(lean))
    tube([b(t, 1) for t in np.linspace(0, .92, 6)] + [V3(*(b(1, 0) + V3(w * .3, 0, 0))), V3(*(b(1, 0) - V3(w * .3, 0, 0)))] + [b(t, -1) for t in np.linspace(.92, 0, 6)], .014, 4, inner=.75, M=M, much=.4)
    tube([V3(a * w / 2, .16 - .02 * (c > 0), c * .25) for a, c in ((1, -1), (1, 0), (1, .8), (.7, 1), (-.7, 1), (-1, .8), (-1, 0), (-1, -1))], .014, 4, inner=.75, M=M, much=.4, closed=True)
    for k in range(rows):
        t = (k + .7) / rows; z1 = -.2 + .42 * t; n = max(8, int(w * 26))
        tube([b(t * .95, 0) + V3((i / n - .5) * w * .95, .022 * (-1) ** i, .012 * (-1) ** (i // 2)) for i in range(n + 1)], .0045, 3, inner=.55, M=M, much=.4, caps=False)
        if k % 2: tube([V3((i / n - .5) * w * .95, .165 - .03 * math.sin(math.pi * i / n), z1 + .024 * (-1) ** i) for i in range(n + 1)], .0045, 3, inner=.55, M=M, much=.4, caps=False)
    for sx in (-1, 1): tube(line((sx * w * .4, .0, -.26), (sx * w * .4, .01, .28), 2), .016, 4, inner=.9, M=M, much=.3); tube(line((sx * w * .4, .01, .1), (sx * w * .44, .15, .05), 1), .012, 4, inner=.9, M=M, much=.3)
seat(.37, .12, .46, .3, .06); seat(-.37, .05, .46, .62, -.16); seat(.05, -.78, 1.16, .34, .02, 5)

# engine, battery tray, a few stripped wires
E = at(.03, 0, 1.46, 0, .12, .05)
box((0, .42, 0), (.46, .3, .32), M=E, n=3); box((0, .62, .01), (.44, .1, .2), M=E, much=.3); box((.02, .69, .01), (.36, .05, .11), .7, .3, E); box((-.33, .38, .02), (.22, .24, .28), M=E); box((.5, .5, .1), (.2, .16, .24), .9, 1., E)
for x, y, z, r in ((.25, .4, .02, .085), (.25, .58, .1, .05), (.25, .52, -.12, .045)): turned([(0, .03), (r * .5, .03), (r * .55, .0), (r * .9, .0), (r, .012), (r, .045), (r * .9, .05)], 12, E @ at(x, y, z), .75)
for i in range(4): tube([V3(-.16 + .1 * i, .62, .1), V3(-.17 + .1 * i, .69, .18), V3(-.15 + .1 * i, .6, .27), V3(-.14 + .09 * i, .45, .28)], .022, 5, inner=.85, M=E, much=.4)
for k in range(9):
    a, d = V3(R.uniform(-.6, .6), R.uniform(.55, .8), R.uniform(1.1, 1.9)) if k < 5 else V3(R.uniform(-.6, .6), .74, .8), R.normal(size=3) * V3(.3, .2, .25)
    tube([a, a + d * .4 + V3(0, .04, 0), a + d * .8 - V3(0, .1, 0), a + d - V3(0, .3, 0)], .005, 3, inner=.6, much=.5, caps=False)

# wheels: pressed steel rims without tyres, with the wire that was in the tyres still round two of them
RIM = [(.028, .012), (.05, .03), (.09, .035), (.125, .01), (.15, .02), (.152, .055), (.19, .075), (.2, .08), (.192, .06), (.165, .05), (.16, -.03), (.185, -.06), (.2, -.075)]
down[0] = False
def wheel(M, wire):
    turned(RIM, 20, M, .35, lambda k, i: not (i == 2 and k % 2)); turned([(0, -.05), (.11, -.05), (.12, -.03), (.12, .0), (.05, .005), (0, .02)], 12, M, .9)
    for j in range(wire):
        r0, w, p = .212 + .016 * j, R.uniform(-.05, .05), R.uniform(0, 6)
        tube([V3(w + .03 * math.sin(a * 2 + p), (r0 + .012 * math.sin(a * 3 + p)) * math.cos(a), (r0 + .012 * math.sin(a * 5 + p)) * math.sin(a)) for a in np.arange(22) * 2 * math.pi / 22], .0045, 3, inner=.5, much=0, closed=True, M=M)
wheel(at(.73, .2, 1.42, 0, .42, .06), 3); wheel(at(-.72, .185, 1.42, 0, math.pi - .1, -.3), 0); wheel(at(.73, .2, -1.4, 0, .02, -.05), 0)
wheel(at(-1.02, .085, -1.72, .2, .3, math.pi / 2 - .1), 2)  # this one has come off
turned([(0, .06), (.1, .06), (.12, .04), (.12, -.04), (.06, -.05), (.04, -.2)], 14, at(-.7, .24, -1.4, 0, math.pi, .08), .8)

# ---------------------------------------------------------------- into Blender (which has z up and looks along -y)
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
P, F, inner, flat = [], [], [], []
for p, f, i, sh in parts:
    n = sum(len(x) for x in P); P.append(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)); F += [tuple(int(k) + n for k in q) for q in f]; inner += [i] * len(p); flat += [sh] * len(f)
P = np.concatenate(P); me = bpy.data.meshes.new('wreck'); me.from_pydata(P.tolist(), [], F); me.update(); me.validate()
o = bpy.data.objects.new('wreck', me); scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
me.attributes.new('inner', 'FLOAT', 'POINT').data.foreach_set('value', inner)
for p in me.polygons: p.use_smooth = True
me.set_sharp_from_angle(angle=math.radians(48))
print('GAME triangles', sum(len(p.vertices) - 2 for p in me.polygons), 'size', np.round(P.max(0) - P.min(0), 2), 'low', P[:, 2].min().round(3))

# what each part gets of the picture: the outside twice as sharp as the inside
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=.5); bpy.ops.object.mode_set(mode='OBJECT')
uv = me.uv_layers.active.data; I = np.array(inner); big = {}
for p in me.polygons:
    k = .5 + .5 * (1 - np.mean([I[v] for v in p.vertices]))
    for l in p.loop_indices: uv[l].uv = uv[l].uv * k
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.0022, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
A = np.array([l.uv[:] for l in me.uv_layers.active.data]); print('GAME uv', A.min(0).round(3), A.max(0).round(3))

# ---------------------------------------------------------------- the burnt surface
mat = bpy.data.materials.new('burnt'); mat.use_nodes = True; mat.use_backface_culling = False; nt = mat.node_tree; me.materials.append(mat); nt.nodes.clear()
def N(kind, ins={}, **kw):
    n = nt.nodes.new(kind)
    for k, v in kw.items(): setattr(n, k, v)
    for k, v in ins.items():
        s = n.inputs[k]
        if isinstance(v, bpy.types.NodeSocket): nt.links.new(v, s)
        else: s.default_value = v
    return n
def ramp(x, *stops):
    n = N('ShaderNodeValToRGB', {0: x}); e = n.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (at_, c) in zip(e, stops): q.position = at_; q.color = (*c, 1) if len(c) == 3 else (c[0],) * 3 + (1,)
    return n.outputs[0]
math_ = lambda op, a, b=0., c=0.: N('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op).outputs[0]
step = lambda x, a, b: N('ShaderNodeMapRange', {0: x, 1: a, 2: b}, interpolation_type='SMOOTHSTEP').outputs[0]
mix = lambda k, a, b: N('ShaderNodeMix', {0: k, 6: a, 7: b}, data_type='RGBA').outputs[2]
geo = N('ShaderNodeNewGeometry'); pos = geo.outputs['Position']; xyz = N('ShaderNodeSeparateXYZ', {0: pos}); up = N('ShaderNodeSeparateXYZ', {0: geo.outputs['Normal']}).outputs[2]; ins = N('ShaderNodeAttribute', attribute_name='inner').outputs['Fac']
noise = lambda s, d=5, r=.55, vec=pos, off=0: N('ShaderNodeTexNoise', {'Vector': N('ShaderNodeVectorMath', {0: vec, 1: (off, off * 1.7, -off)}, operation='ADD').outputs[0], 'Scale': s, 'Detail': d, 'Roughness': r}).outputs[0]
fall = N('ShaderNodeVectorMath', {0: pos, 1: (1, 1, .22)}, operation='MULTIPLY').outputs[0]  # drawn out downwards: runs and streaks
broad, patch, grain, fine, runs = noise(1.5, 4), noise(3.6, 6, .62, off=3), noise(11, 8, .7, off=7), noise(60, 4, .6), noise(7, 6, .6, fall, 5)
steel = ramp(grain, (.3, (.018, .016, .015)), (.48, (.062, .054, .048)), (.6, (.125, .108, .095)), (.75, (.21, .185, .165)))
rust = ramp(grain, (.28, (.05, .02, .011)), (.45, (.15, .052, .02)), (.58, (.31, .118, .038)), (.75, (.44, .205, .075)))
rusty = math_('MAXIMUM', math_('MULTIPLY', step(patch, .51, .58), step(broad, .42, .56)), math_('MULTIPLY', step(runs, .57, .66), .8))
ash = ramp(grain, (.3, (.17, .165, .155)), (.5, (.4, .385, .36)), (.68, (.6, .585, .55)))
soot = ramp(fine, (.35, (.006, .006, .006)), (.7, (.028, .026, .024)))
lift = math_('MULTIPLY', step(up, .25, .8), step(broad, .36, .52))                                 # ash lies on what faces up
bare = math_('MULTIPLY', step(patch, .5, .43), step(broad, .5, .42))                                # and the sides are burnt grey in places
c = mix(math_('MAXIMUM', math_('MULTIPLY', lift, .92), math_('MULTIPLY', bare, .6)), mix(rusty, steel, rust), ash)
height = xyz.outputs[2]; window = math_('MULTIPLY', step(height, .56, .84), step(runs, .4, .58)); low = math_('MULTIPLY', step(height, .42, .2), step(patch, .38, .6)); smoke = step(broad, .6, .72)
black = math_('MAXIMUM', math_('MAXIMUM', math_('MULTIPLY', window, .92), math_('MULTIPLY', low, .85)), smoke)
black = math_('MAXIMUM', math_('MULTIPLY', black, math_('SUBTRACT', 1., math_('MULTIPLY', lift, .75))), math_('MULTIPLY', ins, math_('ADD', .52, math_('MULTIPLY', step(grain, .62, .42), .45))))
c = mix(black, c, soot)
ao = N('ShaderNodeAmbientOcclusion', {'Distance': .4}, samples=8).outputs['AO']; c = N('ShaderNodeMix', {0: 1., 6: c, 7: N('ShaderNodeCombineColor', {i: math_('ADD', .3, math_('MULTIPLY', ao, .74)) for i in range(3)}).outputs[0]}, data_type='RGBA', blend_type='MULTIPLY').outputs[2]
rough = math_('ADD', math_('ADD', math_('MULTIPLY', grain, .6), math_('MULTIPLY', fine, .16)), math_('MULTIPLY', noise(20, 3, .5, off=2), .5))
bump = N('ShaderNodeBump', {'Strength': .9, 'Distance': .022, 'Height': rough}).outputs[0]
glow, shine = N('ShaderNodeEmission', {0: c}), N('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .92, 'Normal': bump, 'Specular IOR Level': .25}); out = N('ShaderNodeOutputMaterial')

SIZE = 1024; scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = False; scene.render.bake.margin = 6
def bake(kind, shader, name, data, samples):
    img = bpy.data.images.new(name, SIZE, SIZE, is_data=data); t = N('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t; nt.links.new(shader.outputs[0], out.inputs[0]); scene.cycles.samples = samples
    bpy.ops.object.bake(type=kind, use_clear=True); img.filepath_raw = f'{OUT}/{name}.jpg'; img.file_format = 'JPEG'; scene.render.image_settings.quality = 88; img.save(quality=88); return t
colour = bake('EMIT', glow, 'wreck_colour', False, 24); normal = bake('NORMAL', shine, 'wreck_normal', True, 4)
# what the game gets: two pictures and nothing else
nt.links.new(colour.outputs[0], shine.inputs['Base Color']); nm = N('ShaderNodeNormalMap', {1: normal.outputs[0]}); nt.links.new(nm.outputs[0], shine.inputs['Normal']); nt.links.new(shine.outputs[0], out.inputs[0])
bpy.ops.export_scene.gltf(filepath=f'{OUT}/wreck.glb', export_format='GLB', use_selection=True, export_image_format='JPEG', export_jpeg_quality=88, export_attributes=False, export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/wreck.blend')
print('GAME file', os.path.getsize(f'{OUT}/wreck.glb') // 1024, 'KB')
