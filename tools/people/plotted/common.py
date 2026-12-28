"""Shared by all the steps. Head space: millimetres, +x her left, +y up, +z forwards, the middle between her eyes at 0. DIR is the folder of the face being made."""
import os, numpy as np; from scipy.spatial.transform import Rotation as Ro
DIR = os.environ.get('FACE', '.') + '/'; ROOT = os.environ.get('PLOT', '.') + '/'; K = 78.0; D = 1400.0  # K: an angle of one radian is 78 mm on the unrolled skin; D: camera to face
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
AXV = lambda v: -76.0 - 28 * sm(-72, -116, v)  # the upright axis everything is measured from; it steps back under the jaw, into the neck
LE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]; RE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
LO = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]


def spline(q, n=12, closed=True):
    q = np.asarray(q, float); q = q if closed else np.r_[[2 * q[0] - q[1]], q, [2 * q[-1] - q[-2]]]; o = []; N = len(q); t = np.linspace(0, 1, n, endpoint=False)[:, None]
    for i in (range(N) if closed else range(1, N - 2)):
        a, b, c, d = q[i - 1], q[i], q[(i + 1) % N], q[(i + 2) % N]; o.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (-a + 3 * b - 3 * c + d) * t**3))
    o = np.concatenate(o); return o if closed else np.r_[o, q[-2:-1]]


def pose(V, kind='head', pitch=-4.5):
    """Tip the head as it is in the picture; the neck bends, the shoulders stay."""
    V = np.asarray(V, float)
    if kind == 'body': return V
    w = np.radians(pitch) * (sm(-150, -20, V[..., 1]) if kind == 'braids' else sm(-138, -100, V[..., 1] + .55 * (V[..., 2] + 104))); y, z = V[..., 1] + 70, V[..., 2] + 95
    return np.stack([V[..., 0], y * np.cos(w) - z * np.sin(w) - 70, y * np.sin(w) + z * np.cos(w) - 95], -1)


def solved(name=None): return np.load((ROOT + 'f/' + name + '/' if name else DIR) + 'face3d.npz')
